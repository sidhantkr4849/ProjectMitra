export type DelayReasonStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'ESCALATED';

export interface DelayEscalationCandidate {
  id: string;
  projectId: string;
  projectName: string;
  category: string;
  description: string;
  responsiblePerson: string;
  resolutionDeadline: Date;
  status: DelayReasonStatus;
  escalatedAt?: Date;
  createdById: string;
  createdByRole: string;
}

export function isDelayReasonDueForEscalation(candidate: Pick<DelayEscalationCandidate, 'status'|'resolutionDeadline'|'escalatedAt'>, now = new Date()): boolean {
  return (candidate.status === 'OPEN' || candidate.status === 'IN_PROGRESS')
    && !candidate.escalatedAt
    && new Date(candidate.resolutionDeadline).getTime() <= now.getTime();
}

export interface DelayEscalationDependencies {
  findNextLevelAdmins(candidate: DelayEscalationCandidate): Promise<string[]>;
  claimEscalation(candidate: DelayEscalationCandidate, escalatedToIds: string[], at: Date): Promise<boolean>;
  recordAudit(candidate: DelayEscalationCandidate, escalatedToIds: string[], at: Date): Promise<void>;
  notifyAdmins(candidate: DelayEscalationCandidate, adminIds: string[], at: Date): Promise<void>;
}

export async function runDelayEscalationSweep(candidates: DelayEscalationCandidate[], now: Date, dependencies: DelayEscalationDependencies): Promise<number> {
  let escalated = 0;
  for (const candidate of candidates) {
    if (!isDelayReasonDueForEscalation(candidate, now)) continue;
    const adminIds = await dependencies.findNextLevelAdmins(candidate);
    if (!await dependencies.claimEscalation(candidate, adminIds, now)) continue;
    await dependencies.recordAudit(candidate, adminIds, now);
    if (adminIds.length) await dependencies.notifyAdmins(candidate, adminIds, now);
    escalated++;
  }
  return escalated;
}
