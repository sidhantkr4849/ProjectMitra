import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readMediaObject, removeMediaObject, resolveMediaStorageConfig, storeMediaObject, validateProductionMediaStorage } from '../mediaStorage.ts';

test('local upload storage remains the default and honors UPLOAD_DIR', () => {
  const config = resolveMediaStorageConfig({ STORAGE_PROVIDER: 'local', UPLOAD_DIR: './persistent/uploads' });
  assert.equal(config.provider, 'local');
  assert.equal(config.uploadDir.endsWith('persistent\\uploads') || config.uploadDir.endsWith('persistent/uploads'), true);
});

test('one S3 adapter configuration supports Cloudflare R2 endpoints', () => {
  const config = resolveMediaStorageConfig({
    NODE_ENV: 'production', STORAGE_PROVIDER: 's3', S3_BUCKET: 'projectmitra-evidence', S3_REGION: 'auto',
    S3_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com', S3_ACCESS_KEY_ID: 'test-access', S3_SECRET_ACCESS_KEY: 'test-secret'
  });
  assert.equal(config.provider, 's3');
  assert.equal(config.region, 'auto');
  assert.equal(config.endpoint, 'https://account-id.r2.cloudflarestorage.com');
  assert.equal(config.forcePathStyle, true);
});

test('S3 mode fails closed on missing credentials and production HTTP endpoints', () => {
  assert.throws(() => resolveMediaStorageConfig({ STORAGE_PROVIDER: 's3', S3_BUCKET: 'bucket' }), /requires S3_BUCKET/);
  assert.throws(() => resolveMediaStorageConfig({
    NODE_ENV: 'production', STORAGE_PROVIDER: 's3', S3_BUCKET: 'bucket', S3_REGION: 'auto',
    S3_ENDPOINT: 'http://r2.example.test', S3_ACCESS_KEY_ID: 'test-access', S3_SECRET_ACCESS_KEY: 'test-secret'
  }), /HTTPS in production/);
});

test('production cannot silently start with local storage on an unspecified ephemeral path', () => {
  const local = resolveMediaStorageConfig({ NODE_ENV: 'production', STORAGE_PROVIDER: 'local' });
  assert.throws(() => validateProductionMediaStorage(local, { NODE_ENV: 'production' }), /persistent UPLOAD_DIR/);
  assert.doesNotThrow(() => validateProductionMediaStorage(local, { NODE_ENV: 'production', UPLOAD_DIR: '/var/data/uploads' }));
});

test('local upload, retrieval, and deletion continue to work through the storage adapter', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'projectmitra-media-test-'));
  const config = resolveMediaStorageConfig({ STORAGE_PROVIDER: 'local', UPLOAD_DIR: directory });
  const bytes = Buffer.from('test image bytes');
  try {
    await storeMediaObject('evidence-test', bytes, 'image/jpeg', config);
    assert.deepEqual(await readMediaObject('evidence-test', config), bytes);
    await removeMediaObject('evidence-test', config);
    await assert.rejects(readMediaObject('evidence-test', config));
    await assert.rejects(storeMediaObject('../outside', bytes, 'image/jpeg', config), /Invalid media storage key/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
