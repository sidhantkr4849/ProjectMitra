import test from 'node:test';
import assert from 'node:assert/strict';
import { csvRow, searchValue } from '../sanitize.ts';

test('search text treats regex input literally and caps its length', () => {
  assert.equal(searchValue('Road (A).*'), 'Road \\(A\\)\\.\\*');
  assert.equal(searchValue('x'.repeat(150)).length, 100);
});

test('CSV output escapes quotes and neutralizes spreadsheet formulas', () => {
  assert.equal(csvRow(['=1+1', 'A "quoted" road']), '"\'=1+1","A ""quoted"" road"');
});
