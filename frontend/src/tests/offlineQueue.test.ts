import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {
  assignLegacyOfflineDataToUser, clearUserOfflineCaches, fieldDb, projectCacheKey, referencePhotoCacheKey,
  reportsForUser, unassignedLegacyReports, type OfflineReport
} from '../offlineQueue.ts';

function report(clientSubmissionId: string, userId?: string): OfflineReport {
  return {
    clientSubmissionId, userId, projectId: 'project-1', reportingDate: '2026-12-25T00:00:00.000Z',
    description: 'Inspection', progressPercentage: 20, completedWork: 'Road base', pendingWork: 'Drainage',
    latitude: 28.6, longitude: 77.2, accuracy: 12, locationVerificationStatus: 'PENDING_REVIEW', attempts: 0
  };
}

test('offline reports are only returned to their owning account', () => {
  const reports = [report('a', 'user-a'), report('b', 'user-b'), report('legacy')];
  assert.deepEqual(reportsForUser(reports, 'user-a').map(item => item.clientSubmissionId), ['a']);
  assert.deepEqual(reportsForUser(reports, 'user-b').map(item => item.clientSubmissionId), ['b']);
});

test('legacy queue records remain unassigned until an explicit recovery action', () => {
  const reports = [report('assigned', 'user-a'), report('legacy-report')];
  assert.deepEqual(unassignedLegacyReports(reports).map(item => item.clientSubmissionId), ['legacy-report']);
});

test('offline project and reference photo caches use account-specific keys', () => {
  assert.notEqual(projectCacheKey('user-a'), projectCacheKey('user-b'));
  assert.notEqual(referencePhotoCacheKey('user-a', 'project-1'), referencePhotoCacheKey('user-b', 'project-1'));
});

test('legacy recovery keeps queued reports while logout clears user project and photo caches', async () => {
  const db = await fieldDb();
  try {
    const oldReport = { ...report('legacy-report'), photo: new Blob(['photo']), latitude: 28.6, longitude: 77.2 };
    await db.put('reports', oldReport);
    await db.put('projects', [{ _id: 'project-1', name: 'Cached site' }], 'assigned');
    await db.put('referencePhotos', { blob: new Blob(['reference']) }, 'project-1');

    assert.equal(await assignLegacyOfflineDataToUser('user-a'), 1);
    assert.equal((await db.get('reports', 'legacy-report')).userId, 'user-a');
    assert.deepEqual(await db.get('projects', projectCacheKey('user-a')), [{ _id: 'project-1', name: 'Cached site' }]);
    assert.ok(await db.get('referencePhotos', referencePhotoCacheKey('user-a', 'project-1')));

    await clearUserOfflineCaches('user-a');
    assert.equal(await db.get('projects', projectCacheKey('user-a')), undefined);
    assert.equal(await db.get('referencePhotos', referencePhotoCacheKey('user-a', 'project-1')), undefined);
    assert.ok(await db.get('reports', 'legacy-report'), 'logout cache cleanup must retain pending report, GPS, and photo');
    assert.equal(reportsForUser(await db.getAll('reports'), 'user-b').length, 0);
  } finally {
    db.close();
  }
});
