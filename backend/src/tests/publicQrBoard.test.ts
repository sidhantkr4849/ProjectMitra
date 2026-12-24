import test from 'node:test';
import assert from 'node:assert/strict';
import { selectLatestVerifiedProgress } from '../publicQrBoard.ts';

test('public QR board chooses the newest verified progress record', () => {
  const latest = selectLatestVerifiedProgress([
    { percentage: 45, capturedAt: '2026-02-01T00:00:00Z' },
    { percentage: 62.5, capturedAt: '2026-03-15T00:00:00Z' },
    { percentage: 90, capturedAt: '2025-12-01T00:00:00Z' }
  ]);
  assert.equal(latest?.percentage, 62.5);
  assert.equal(latest?.capturedAt.toISOString(), '2026-03-15T00:00:00.000Z');
});

test('public QR board reports no verified progress when records are absent or invalid', () => {
  assert.equal(selectLatestVerifiedProgress([]), null);
  assert.equal(selectLatestVerifiedProgress([{ percentage: 101, capturedAt: '2026-03-15' }]), null);
  assert.equal(selectLatestVerifiedProgress([{ percentage: 50, capturedAt: 'invalid' }]), null);
});
