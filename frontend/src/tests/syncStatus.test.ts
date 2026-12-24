import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDisplayLabel, toSyncDisplayState } from '../utils/syncStatus.ts';

test('maps server and local sync states to the report labels', () => {
  assert.equal(syncDisplayLabel('PENDING'), 'Saved locally');
  assert.equal(syncDisplayLabel('SYNCING'), 'Syncing');
  assert.equal(syncDisplayLabel('SYNCED'), 'Synced');
  assert.equal(syncDisplayLabel('FAILED'), 'Needs attention');
  assert.equal(toSyncDisplayState('NEEDS_ATTENTION'), 'NEEDS_ATTENTION');
});
