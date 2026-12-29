import { readFileSync, readdirSync } from 'node:fs';
import { createDb, type Sql } from '../src/lib/db.ts';

export const TEST_URL = process.env.DATABASE_URL_TEST ?? 'postgresql://postgres@127.0.0.1:54329/tds_test';

/** Fresh schema from the real migration on every call. Refuses to touch non-local databases. */
export async function freshDb(): Promise<Sql> {
  if (!/@(localhost|127\.0\.0\.1)/.test(TEST_URL)) throw new Error('Tests only run against a local database.');
  const sql = createDb(TEST_URL, { max: 4 });
  await sql.unsafe('drop schema public cascade; create schema public;');
  const dir = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) await sql.unsafe(readFileSync(new URL(f, dir), 'utf8'));
  return sql;
}
export const PASSWORD = 'correct horse battery';
