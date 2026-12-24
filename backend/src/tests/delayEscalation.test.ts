import test from 'node:test';
import assert from 'node:assert/strict';
import { isDelayReasonDueForEscalation, runDelayEscalationSweep, type DelayEscalationCandidate } from '../delayEscalation.ts';

const now = new Date('2026-12-23T12:00:00.000Z');
const overdue: DelayEscalationCandidate = {
  id: 'reason-1', projectId: 'project-1', projectName: 'Test road', category: 'MATERIAL_SHORTAGE',
  description: 'Steel delivery is late.', responsiblePerson: 'Site supervisor',
  resolutionDeadline: new Date('2026-12-22T12:00:00.000Z'), status: 'OPEN',
  createdById: 'officer-1', createdByRole: 'GOVERNMENT_OFFICER'
};

test('only overdue open or in-progress reasons are due for escalation', () => {
  assert.equal(isDelayReasonDueForEscalation(overdue, now), true);
  assert.equal(isDelayReasonDueForEscalation({ ...overdue, status: 'IN_PROGRESS' }, now), true);
  assert.equal(isDelayReasonDueForEscalation({ ...overdue, status: 'RESOLVED' }, now), false);
  assert.equal(isDelayReasonDueForEscalation({ ...overdue, resolutionDeadline: new Date('2026-12-24T12:00:00.000Z') }, now), false);
  assert.equal(isDelayReasonDueForEscalation({ ...overdue, escalatedAt: now }, now), false);
});

test('scheduled escalation claims once, records an audit event and notifies next-level admins', async () => {
  const claimed = new Set<string>();
  const audits: string[] = [];
  const notifications: string[][] = [];
  const dependencies = {
    findNextLevelAdmins: async () => ['admin-1'],
    claimEscalation: async (candidate: DelayEscalationCandidate) => {
      if (claimed.has(candidate.id)) return false;
      claimed.add(candidate.id);
      return true;
    },
    recordAudit: async (candidate: DelayEscalationCandidate) => { audits.push(candidate.id); },
    notifyAdmins: async (_candidate: DelayEscalationCandidate, adminIds: string[]) => { notifications.push(adminIds); }
  };

  assert.equal(await runDelayEscalationSweep([overdue], now, dependencies), 1);
  assert.equal(await runDelayEscalationSweep([overdue], now, dependencies), 0);
  assert.deepEqual(audits, ['reason-1']);
  assert.deepEqual(notifications, [['admin-1']]);
});
