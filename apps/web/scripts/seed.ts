/**
 * Apply supabase/seed.sql against the configured DATABASE_URL.
 * Safe to re-run — the seed SQL uses ON CONFLICT DO NOTHING.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { config } from 'dotenv';
import postgres from 'postgres';

config({ path: '.env.local' });
config({ path: '.env' });

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL not set.');

  const sql = postgres(url, { max: 1, prepare: false });
  const seedPath = path.resolve(process.cwd(), '../../supabase/seed.sql');
  const body = await readFile(seedPath, 'utf8');

  await sql.unsafe(body);
  console.log('✓ seeded');
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
