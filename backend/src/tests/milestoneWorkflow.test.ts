import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOfficerReview, parseOfficerReview } from '../milestoneWorkflow.ts';

const submittedPending = { submissionStatus: 'SUBMITTED', approvalStatus: 'PENDING', verificationStatus: 'PENDING' } as const;
const submittedVerified = { ...submittedPending, verificationStatus: 'VERIFIED' } as const;

test('officer rejection requires a readable reason and trims it', () => {
  assert.equal(parseOfficerReview('reject', {}).success, false);
  assert.equal(parseOfficerReview('reject', { remarks: '  ' }).success, false);
  const parsed = parseOfficerReview('reject', { remarks: '  Missing site evidence  ' });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.remarks, 'Missing site evidence');
});

test('approval is blocked until engineer verification is recorded', () => {
  const result = applyOfficerReview(submittedPending, 'approve');
  assert.equal(result.success, false);
  if (!result.success) assert.equal(result.code, 'ENGINEERING_VERIFICATION_REQUIRED');
});

test('verified milestone can be approved with an auditable review time', () => {
  const reviewedAt = new Date('2026-12-23T12:00:00.000Z');
  const result = applyOfficerReview(submittedVerified, 'approve', reviewedAt);
  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.changes, {
      submissionStatus: 'APPROVED',
      approvalStatus: 'APPROVED',
      reviewedAt,
      actualCompletionDate: reviewedAt
    });
  }
});

test('officer rejection returns a milestone to the worker for resubmission', () => {
  const reviewedAt = new Date('2026-12-23T12:00:00.000Z');
  const result = applyOfficerReview(submittedVerified, 'reject', reviewedAt);
  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.changes, {
      submissionStatus: 'NEEDS_INFO',
      approvalStatus: 'REJECTED',
      reviewedAt
    });
  }
});
