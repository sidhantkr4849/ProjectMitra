import { openDB } from 'idb';

export interface OfflineReport {
  clientSubmissionId: string;
  userId?: string;
  projectId: string;
  reportingDate: string;
  description: string;
  progressPercentage: number;
  completedWork: string;
  pendingWork: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  locationVerificationStatus: string;
  photo?: Blob;
  photoName?: string;
  mediaIds?: string[];
  syncState?: 'SAVED_LOCALLY' | 'SYNCING' | 'SYNCED' | 'NEEDS_ATTENTION';
  attempts: number;
  lastError?: string;
}

export function fieldDb() {
  return openDB('projectmitra-field', 3, {
    upgrade(db, oldVersion, _oldObjectStoreNames, transaction) {
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects');
      if (!db.objectStoreNames.contains('reports')) db.createObjectStore('reports', { keyPath: 'clientSubmissionId' });
      if (!db.objectStoreNames.contains('referencePhotos')) db.createObjectStore('referencePhotos');
      if (oldVersion < 3 && !transaction.objectStore('reports').indexNames.contains('by-user')) {
        transaction.objectStore('reports').createIndex('by-user', 'userId');
      }
    }
  });
}

export function projectCacheKey(userId: string) { return `user:${userId}:assigned`; }
export function referencePhotoCacheKey(userId: string, projectId: string) { return `user:${userId}:project:${projectId}`; }
export function reportsForUser(reports: OfflineReport[], userId: string) { return reports.filter(report => report.userId === userId); }
export function unassignedLegacyReports(reports: OfflineReport[]) { return reports.filter(report => !report.userId); }

export async function pendingOfflineReportCount(userId: string) {
  if (!userId || typeof indexedDB === 'undefined') return 0;
  const db = await fieldDb();
  const reports = await db.getAll('reports') as OfflineReport[];
  return reportsForUser(reports, userId).length;
}

export async function assignLegacyOfflineDataToUser(userId: string) {
  const db = await fieldDb();
  const tx = db.transaction(['reports', 'projects', 'referencePhotos'], 'readwrite');
  const reports = await tx.objectStore('reports').getAll() as OfflineReport[];
  const legacy = unassignedLegacyReports(reports);
  for (const report of legacy) await tx.objectStore('reports').put({ ...report, userId });

  const projectStore = tx.objectStore('projects');
  const legacyProjects = await projectStore.get('assigned');
  if (legacyProjects) {
    await projectStore.put(legacyProjects, projectCacheKey(userId));
    await projectStore.delete('assigned');
  }
  const referenceStore = tx.objectStore('referencePhotos');
  for (const key of await referenceStore.getAllKeys()) {
    if (typeof key !== 'string' || key.startsWith('user:')) continue;
    const photo = await referenceStore.get(key);
    await referenceStore.put(photo, referencePhotoCacheKey(userId, key));
    await referenceStore.delete(key);
  }
  await tx.done;
  return legacy.length;
}

export async function clearUserOfflineCaches(userId: string) {
  const db = await fieldDb();
  const tx = db.transaction(['projects', 'referencePhotos'], 'readwrite');
  const projectStore = tx.objectStore('projects');
  await projectStore.delete(projectCacheKey(userId));
  const referenceStore = tx.objectStore('referencePhotos');
  const prefix = `user:${userId}:project:`;
  for (const key of await referenceStore.getAllKeys()) {
    if (typeof key === 'string' && key.startsWith(prefix)) await referenceStore.delete(key);
  }
  await tx.done;
}
