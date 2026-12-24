import test from 'node:test';
import assert from 'node:assert/strict';
import { createQrMatrix } from '../utils/qr.ts';

test('creates a deterministic Version 5 QR matrix with finder and timing patterns', () => {
  const matrix = createQrMatrix('https://example.org/qr-board/123456789012345678901234');
  assert.equal(matrix.length, 37);
  assert.ok(matrix.every(row => row.length === 37 && row.every(module => typeof module === 'boolean')));
  assert.deepEqual(matrix, createQrMatrix('https://example.org/qr-board/123456789012345678901234'));
  assert.equal(matrix[0]?.[0], true);
  assert.equal(matrix[1]?.[1], false);
  assert.equal(matrix[2]?.[2], true);
  assert.equal(matrix[3]?.[3], true);
  assert.equal(matrix[3]?.[4], true);
  assert.equal(matrix[3]?.[5], false);
  assert.equal(matrix[3]?.[6], true);
  assert.equal(matrix[29]?.[8], true);
});

test('rejects board URLs beyond the selected QR version capacity', () => {
  assert.throws(() => createQrMatrix('x'.repeat(107)), /106 UTF-8 bytes/);
});
