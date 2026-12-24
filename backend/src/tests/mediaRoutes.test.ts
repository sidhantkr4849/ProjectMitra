import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jwt from 'jsonwebtoken';
import { AuditLogModel, MediaAssetModel, ProjectModel, UserModel } from '../models.ts';

test('upload authorization and public/private media routes preserve evidence permissions', async () => {
  const previousEnv = { NODE_ENV: process.env.NODE_ENV, JWT_SECRET: process.env.JWT_SECRET, UPLOAD_DIR: process.env.UPLOAD_DIR, STORAGE_PROVIDER: process.env.STORAGE_PROVIDER, WEB_ORIGIN: process.env.WEB_ORIGIN };
  const uploadDir = await mkdtemp(join(tmpdir(), 'projectmitra-media-route-test-'));
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'media-route-test-secret-long-enough-for-hmac';
  process.env.UPLOAD_DIR = uploadDir;
  process.env.STORAGE_PROVIDER = 'local';
  process.env.WEB_ORIGIN = 'http://localhost:5173';

  const originalUserFindById = UserModel.findById;
  const originalProjectFindById = ProjectModel.findById;
  const originalMediaFindById = MediaAssetModel.findById;
  const originalMediaCreate = MediaAssetModel.create;
  const originalAuditCreate = AuditLogModel.create;
  const engineerId = '507f1f77bcf86cd799439011';
  const assignedProjectId = '507f1f77bcf86cd799439012';
  const otherProjectId = '507f1f77bcf86cd799439013';
  const mediaId = '507f1f77bcf86cd799439014';
  let authRole = 'FIELD_ENGINEER';
  let assignedProject: any = { _id: assignedProjectId, isPublic: false, engineerIds: [engineerId], employeeIds: [], contractorId: undefined };
  let otherProject: any = { _id: otherProjectId, isPublic: false, engineerIds: [], employeeIds: [], contractorId: undefined };
  const mediaRecords = new Map<string, any>();
  let mediaCreateCalls = 0;

  (UserModel as any).findById = () => Promise.resolve({ _id: engineerId, name: 'Test user', email: 'test@example.test', role: authRole, isActive: true, demonstration: false });
  (ProjectModel as any).findById = (id: string) => {
    const project = String(id) === assignedProjectId ? assignedProject : String(id) === otherProjectId ? otherProject : null;
    const query: any = { populate() { return this; }, then(resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) { return Promise.resolve(project).then(resolve, reject); } };
    return query;
  };
  (MediaAssetModel as any).findById = (id: string) => Promise.resolve(mediaRecords.get(String(id)) || null);
  (MediaAssetModel as any).create = async (value: any) => {
    mediaCreateCalls++;
    const media = { ...value, _id: mediaId };
    mediaRecords.set(mediaId, media);
    return media;
  };
  (AuditLogModel as any).create = async () => ({});

  try {
    const { app } = await import('../server.ts');
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;
    const token = jwt.sign({ sub: engineerId }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const cookie = `projectmitra_session=${encodeURIComponent(token)}`;
    const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    try {
      const deniedForm = new FormData();
      deniedForm.set('projectId', otherProjectId);
      deniedForm.set('file', new Blob([bytes], { type: 'image/png' }), 'private.png');
      const deniedUpload = await fetch(`${base}/api/v1/media/upload`, { method: 'POST', headers: { cookie }, body: deniedForm });
      assert.equal(deniedUpload.status, 403);
      assert.equal(mediaCreateCalls, 0);

      const form = new FormData();
      form.set('projectId', assignedProjectId);
      form.set('file', new Blob([bytes], { type: 'image/png' }), 'field-evidence.png');
      const upload = await fetch(`${base}/api/v1/media/upload`, { method: 'POST', headers: { cookie }, body: form });
      assert.equal(upload.status, 201);
      const created = (await upload.json()).data;
      assert.equal(created._id, mediaId);
      assert.equal(created.imageHash, createHash('sha256').update(bytes).digest('hex'));

      const privateRead = await fetch(`${base}/api/v1/media/${mediaId}/file`, { headers: { cookie } });
      assert.equal(privateRead.status, 200);
      assert.deepEqual(Buffer.from(await privateRead.arrayBuffer()), bytes);
      assert.equal(privateRead.headers.get('cache-control'), 'private, no-store');

      const unauthenticatedPrivateRead = await fetch(`${base}/api/v1/media/${mediaId}/file`);
      assert.equal(unauthenticatedPrivateRead.status, 401);

      const hiddenPublicRead = await fetch(`${base}/api/v1/public/media/${mediaId}`);
      assert.equal(hiddenPublicRead.status, 404);

      const media = mediaRecords.get(mediaId);
      media.verificationStatus = 'VERIFIED';
      media.isPublicApproved = true;
      assignedProject.isPublic = true;
      const approvedPublicRead = await fetch(`${base}/api/v1/public/media/${mediaId}`);
      assert.equal(approvedPublicRead.status, 200);
      assert.deepEqual(Buffer.from(await approvedPublicRead.arrayBuffer()), bytes);

      assignedProject.isPublic = false;
      const privateProjectPublicRead = await fetch(`${base}/api/v1/public/media/${mediaId}`);
      assert.equal(privateProjectPublicRead.status, 404);

      assignedProject.engineerIds = [];
      const unassignedPrivateRead = await fetch(`${base}/api/v1/media/${mediaId}/file`, { headers: { cookie } });
      assert.equal(unassignedPrivateRead.status, 403);

      authRole = 'GOVERNMENT_EMPLOYEE';
      const employeeWrite = await fetch(`${base}/api/v1/projects`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
      assert.equal(employeeWrite.status, 403);
      authRole = 'GOVERNMENT_OFFICER';
      const officerWrite = await fetch(`${base}/api/v1/projects`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: '{}' });
      assert.equal(officerWrite.status, 400, 'authorized officers reach project validation');
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  } finally {
    (UserModel as any).findById = originalUserFindById;
    (ProjectModel as any).findById = originalProjectFindById;
    (MediaAssetModel as any).findById = originalMediaFindById;
    (MediaAssetModel as any).create = originalMediaCreate;
    (AuditLogModel as any).create = originalAuditCreate;
    await rm(uploadDir, { recursive: true, force: true });
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
