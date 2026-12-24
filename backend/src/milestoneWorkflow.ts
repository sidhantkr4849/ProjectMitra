import { z } from 'zod';

export type OfficerReviewAction = 'approve' | 'reject';

export interface MilestoneWorkflowState {
  submissionStatus: 'DRAFT' | 'SUBMITTED' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  verificationStatus: 'PENDING' | 'VERIFIED' | 'NEEDS_REVIEW';
}

export type OfficerReviewInputResult =
  | { success: true; data: { action: OfficerReviewAction; remarks: string } }
  | { success: false; code: 'INVALID_ACTION' | 'VALIDATION_ERROR'; message: string };

export function parseOfficerReview(action: unknown, input: unknown): OfficerReviewInputResult {
  if (action !== 'approve' && action !== 'reject') {
    return { success: false, code: 'INVALID_ACTION', message: 'Review action must be approve or reject.' };
  }
  const schema = action === 'reject'
    ? z.object({ remarks: z.string().trim().min(3).max(1000) })
    : z.object({ remarks: z.string().trim().max(1000).default('') });
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      code: 'VALIDATION_ERROR',
      message: action === 'reject'
        ? 'A rejection reason of at least 3 characters is required.'
        : 'Review remarks are invalid.'
    };
  }
  return { success: true, data: { action, remarks: parsed.data.remarks } };
}

export type OfficerReviewTransitionResult =
  | { success: true; changes: { submissionStatus: 'APPROVED' | 'NEEDS_INFO'; approvalStatus: 'APPROVED' | 'REJECTED'; reviewedAt: Date; actualCompletionDate?: Date } }
  | { success: false; code: 'INVALID_WORKFLOW' | 'ENGINEERING_VERIFICATION_REQUIRED'; message: string };

export function applyOfficerReview(state: MilestoneWorkflowState, action: OfficerReviewAction, reviewedAt = new Date()): OfficerReviewTransitionResult {
  if (state.submissionStatus !== 'SUBMITTED') {
    return { success: false, code: 'INVALID_WORKFLOW', message: 'Only submitted milestones can be reviewed.' };
  }
  if (action === 'approve' && state.verificationStatus !== 'VERIFIED') {
    return { success: false, code: 'ENGINEERING_VERIFICATION_REQUIRED', message: 'An assigned field engineer must verify this milestone before approval.' };
  }
  const approved = action === 'approve';
  return {
    success: true,
    changes: {
      submissionStatus: approved ? 'APPROVED' : 'NEEDS_INFO',
      approvalStatus: approved ? 'APPROVED' : 'REJECTED',
      reviewedAt,
      ...(approved ? { actualCompletionDate: reviewedAt } : {})
    }
  };
}
