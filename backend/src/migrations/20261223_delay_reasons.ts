import type { Db } from 'mongodb';

export const delayReasonsMigrationId = '20261223_create_delay_reasons';

export async function upDelayReasonsMigration(db: Db): Promise<void> {
  if (!await db.listCollections({ name: 'delayreasons' }).hasNext()) {
    await db.createCollection('delayreasons');
  }
  const reasons = db.collection('delayreasons');
  await reasons.createIndex({ status: 1, resolutionDeadline: 1, escalatedAt: 1 }, { name: 'delay_reason_escalation_due' });
  await reasons.createIndex({ projectId: 1, status: 1, resolutionDeadline: 1 }, { name: 'delay_reason_project_status_deadline' });
}
