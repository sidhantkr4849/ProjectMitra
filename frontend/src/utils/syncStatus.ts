export type SyncDisplayState = 'SAVED_LOCALLY' | 'SYNCING' | 'SYNCED' | 'NEEDS_ATTENTION';

export function toSyncDisplayState(status?: string): SyncDisplayState {
  if (status === 'SYNCING') return 'SYNCING';
  if (status === 'FAILED' || status === 'NEEDS_ATTENTION') return 'NEEDS_ATTENTION';
  if (status === 'PENDING' || status === 'SAVED_LOCALLY') return 'SAVED_LOCALLY';
  return 'SYNCED';
}

export function syncDisplayLabel(status?: string): string {
  const state = toSyncDisplayState(status);
  if (state === 'SAVED_LOCALLY') return 'Saved locally';
  if (state === 'SYNCING') return 'Syncing';
  if (state === 'NEEDS_ATTENTION') return 'Needs attention';
  return 'Synced';
}
