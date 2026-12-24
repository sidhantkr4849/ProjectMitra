import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBudgetProgressMismatch, getBudgetMismatchThreshold } from '../budgetProgress.ts';

test('spend versus physical progress uses the configured strict threshold', () => {
  assert.equal(calculateBudgetProgressMismatch(1000, 500, 30, 20).isMismatch, false);
  const mismatch = calculateBudgetProgressMismatch(1000, 510, 30, 20);
  assert.equal(mismatch.isMismatch, true);
  assert.equal(mismatch.spendPercentage, 51);
  assert.equal(mismatch.gapPercentagePoints, 21);
});

test('zero budget and invalid values do not create a false mismatch', () => {
  assert.equal(calculateBudgetProgressMismatch(0, 50, 0).isMismatch, false);
  assert.equal(calculateBudgetProgressMismatch(1000, Number.NaN, Number.NaN).spendPercentage, 0);
});

test('budget mismatch threshold defaults to 20 and accepts a non-negative override', () => {
  assert.equal(getBudgetMismatchThreshold(undefined), 20);
  assert.equal(getBudgetMismatchThreshold('35'), 35);
  assert.equal(getBudgetMismatchThreshold('-1'), 20);
});
