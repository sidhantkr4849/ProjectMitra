import test from 'node:test';
import assert from 'node:assert/strict';
import { csvRow } from '../utils/csv.ts';

test('CSV output quotes fields and neutralizes spreadsheet formulas', () => {
  assert.equal(csvRow(['@SUM(A1:A2)', 'North "corridor"']), '"\'@SUM(A1:A2)","North ""corridor"""');
});
