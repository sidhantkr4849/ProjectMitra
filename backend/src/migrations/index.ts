import type { Db } from 'mongodb';
import { delayReasonsMigrationId, upDelayReasonsMigration } from './20261223_delay_reasons.ts';

const migrations = [{ id: delayReasonsMigrationId, up: upDelayReasonsMigration }];

export async function applyMigrations(db: Db): Promise<string[]> {
  const history = db.collection<{ _id: string; appliedAt: Date }>('schema_migrations');
  const applied: string[] = [];
  for (const migration of migrations) {
    if (await history.findOne({ _id: migration.id })) continue;
    await migration.up(db);
    await history.insertOne({ _id: migration.id, appliedAt: new Date() });
    applied.push(migration.id);
  }
  return applied;
}
