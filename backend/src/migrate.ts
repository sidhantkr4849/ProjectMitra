import 'dotenv/config';
import mongoose from 'mongoose';
import { applyMigrations } from './migrations/index.ts';

await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/projectmitra');
try {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB connection is unavailable.');
  const applied = await applyMigrations(db);
  console.log(applied.length ? 'Applied migrations: ' + applied.join(', ') : 'Database migrations are current.');
} finally {
  await mongoose.disconnect();
}
