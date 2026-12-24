import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export type MediaStorageProvider = 'local' | 's3';

export interface MediaStorageConfig {
  provider: MediaStorageProvider;
  uploadDir: string;
  bucket?: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
  forcePathStyle: boolean;
}

export function resolveMediaStorageConfig(env: NodeJS.ProcessEnv = process.env): MediaStorageConfig {
  const providerValue = (env.STORAGE_PROVIDER || env.STORAGE_CONFIGURATION || 'local').trim().toLowerCase();
  if (providerValue !== 'local' && providerValue !== 's3') throw new Error('STORAGE_PROVIDER must be either local or s3.');
  const uploadDir = resolve(env.UPLOAD_DIR || './uploads');
  if (providerValue === 'local') return { provider: 'local', uploadDir, forcePathStyle: false };

  const bucket = env.S3_BUCKET?.trim();
  const region = env.S3_REGION?.trim();
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY;
  const endpoint = env.S3_ENDPOINT?.trim() || undefined;
  if (!bucket || !region || !accessKeyId || !secretAccessKey) {
    throw new Error('S3 storage requires S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.');
  }
  if (endpoint) {
    const parsed = new URL(endpoint);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('S3_ENDPOINT must use HTTP or HTTPS.');
    if (env.NODE_ENV === 'production' && parsed.protocol !== 'https:') throw new Error('S3_ENDPOINT must use HTTPS in production.');
  }
  return {
    provider: 's3', uploadDir, bucket, region, endpoint, accessKeyId, secretAccessKey,
    sessionToken: env.S3_SESSION_TOKEN?.trim() || undefined,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true' || (env.S3_FORCE_PATH_STYLE !== 'false' && Boolean(endpoint))
  };
}

export function validateProductionMediaStorage(config: MediaStorageConfig, env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV === 'production' && config.provider === 'local' && !env.UPLOAD_DIR) {
    throw new Error('Production local media storage requires an explicit persistent UPLOAD_DIR. Prefer private S3-compatible storage.');
  }
}

let client: S3Client | undefined;
function getS3Client(config: MediaStorageConfig) {
  if (!client) {
    if (config.provider !== 's3' || !config.bucket || !config.region || !config.accessKeyId || !config.secretAccessKey) {
      throw new Error('S3 storage configuration is incomplete.');
    }
    client = new S3Client({
      region: config.region,
      ...(config.endpoint ? { endpoint: config.endpoint } : {}),
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
        ...(config.sessionToken ? { sessionToken: config.sessionToken } : {})
      }
    });
  }
  return client;
}

function checkedLocalPath(config: MediaStorageConfig, key: string) {
  if (!key || key.includes('\\') || key.startsWith('/') || key.split('/').some(part => part === '..' || part === '')) {
    throw new Error('Invalid media storage key.');
  }
  const file = resolve(config.uploadDir, key);
  const rel = relative(config.uploadDir, file);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Invalid media storage key.');
  return file;
}

export async function storeMediaObject(key: string, bytes: Buffer, contentType: string, config = resolveMediaStorageConfig()) {
  if (config.provider === 'local') {
    const file = checkedLocalPath(config, key);
    await mkdir(config.uploadDir, { recursive: true });
    await writeFile(file, bytes, { flag: 'wx' });
    return;
  }
  await getS3Client(config).send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: bytes, ContentType: contentType }));
}

export async function readMediaObject(key: string, config = resolveMediaStorageConfig()): Promise<Buffer> {
  if (config.provider === 'local') return readFile(checkedLocalPath(config, key));
  const result = await getS3Client(config).send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  if (!result.Body) throw new Error('Stored media object has no response body.');
  return Buffer.from(await result.Body.transformToByteArray());
}

export async function removeMediaObject(key: string, config = resolveMediaStorageConfig()) {
  if (config.provider === 'local') {
    await unlink(checkedLocalPath(config, key)).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
    return;
  }
  await getS3Client(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
}

export async function assertMediaStorageReady(config = resolveMediaStorageConfig()) {
  if (config.provider === 'local') {
    await mkdir(config.uploadDir, { recursive: true });
    return;
  }
  getS3Client(config);
}
