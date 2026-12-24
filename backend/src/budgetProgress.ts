export interface BudgetProgressMismatch {
  spendPercentage: number;
  physicalProgress: number;
  gapPercentagePoints: number;
  thresholdPercentagePoints: number;
  isMismatch: boolean;
}

export function getBudgetMismatchThreshold(value: string | undefined = process.env.BUDGET_PROGRESS_MISMATCH_THRESHOLD_PERCENT): number {
  if (value === undefined || value.trim() === '') return 20;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 20;
}

export function calculateBudgetProgressMismatch(
  sanctionedBudget: number,
  spentAmount: number,
  physicalProgress: number,
  thresholdPercentagePoints = 20
): BudgetProgressMismatch {
  const spendPercentage = Number.isFinite(sanctionedBudget) && sanctionedBudget > 0
    ? Math.max(0, Number.isFinite(spentAmount) ? spentAmount : 0) / sanctionedBudget * 100
    : 0;
  const progress = Math.min(100, Math.max(0, Number.isFinite(physicalProgress) ? physicalProgress : 0));
  const threshold = Math.max(0, Number.isFinite(thresholdPercentagePoints) ? thresholdPercentagePoints : 20);
  const gapPercentagePoints = spendPercentage - progress;
  return {
    spendPercentage,
    physicalProgress: progress,
    gapPercentagePoints,
    thresholdPercentagePoints: threshold,
    isMismatch: gapPercentagePoints > threshold
  };
}
