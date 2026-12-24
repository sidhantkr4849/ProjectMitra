import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBeforeAfterPair, selectLatestVerifiedPhoto, type VerifiedPhotoCandidate } from '../photoComparison.ts';

const photo = (id: string, capturedAt: string, latitude = 28.6139, longitude = 77.2090, verificationStatus = 'VERIFIED'): VerifiedPhotoCandidate => ({
  id, url: '/media/' + id, originalName: id + '.jpg', capturedAt, coordinates: { latitude, longitude }, verificationStatus
});

test('chooses the earliest and latest verified photos from one site location', () => {
  const pair = buildBeforeAfterPair([
    photo('old', '2026-01-01T00:00:00Z'),
    photo('middle', '2026-02-01T00:00:00Z', 28.61395, 77.20901),
    photo('latest', '2026-03-01T00:00:00Z'),
    photo('other-site', '2026-05-01T00:00:00Z', 28.8, 77.4)
  ]);
  assert.equal(pair?.before.id, 'old');
  assert.equal(pair?.after.id, 'latest');
});

test('does not compare unverified, undated, unlocated, or distant photos', () => {
  assert.equal(buildBeforeAfterPair([photo('a', '2026-01-01T00:00:00Z'), photo('b', '2026-02-01T00:00:00Z', 29, 78)]), null);
  assert.equal(buildBeforeAfterPair([photo('a', '2026-01-01T00:00:00Z'), photo('b', '2026-02-01T00:00:00Z', 28.6139, 77.2090, 'UNVERIFIED')]), null);
  assert.equal(buildBeforeAfterPair([{ ...photo('a', '2026-01-01T00:00:00Z'), coordinates: undefined }, photo('b', '2026-02-01T00:00:00Z')]), null);
  assert.equal(buildBeforeAfterPair([photo('a', '2026-01-01T00:00:00Z'), { ...photo('b', 'invalid-date'), id: 'b' }]), null);
});

test('keeps both selected endpoints within the same-location radius', () => {
  const pair = buildBeforeAfterPair([
    photo('first', '2026-01-01T00:00:00Z', 28.6139, 77.2090),
    photo('middle', '2026-02-01T00:00:00Z', 28.61408, 77.2090),
    photo('last', '2026-03-01T00:00:00Z', 28.61426, 77.2090)
  ]);
  assert.ok(pair);
  assert.notDeepEqual([pair.before.id, pair.after.id], ['first', 'last']);
});

test('selects the latest verified photo for the offline camera guide', () => {
  const latest = selectLatestVerifiedPhoto([
    photo('old', '2026-01-01T00:00:00Z'),
    photo('latest', '2026-02-01T00:00:00Z'),
    photo('unverified', '2026-03-01T00:00:00Z', 28.6139, 77.2090, 'UNVERIFIED')
  ]);
  assert.equal(latest?.id, 'latest');
});
