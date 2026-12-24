export interface VerifiedProgressCandidate {
  percentage: number;
  capturedAt: Date | string;
}

export interface VerifiedProgressSummary {
  percentage: number;
  capturedAt: Date;
}

export function selectLatestVerifiedProgress(candidates: VerifiedProgressCandidate[]): VerifiedProgressSummary | null {
  const valid = candidates.flatMap(candidate => {
    const capturedAt = new Date(candidate.capturedAt);
    if (!Number.isFinite(candidate.percentage) || candidate.percentage < 0 || candidate.percentage > 100
      || !Number.isFinite(capturedAt.getTime())) return [];
    return [{ percentage: candidate.percentage, capturedAt }];
  });
  return valid.sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime())[0] || null;
}
