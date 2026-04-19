/**
 * Hand-rolled SQL migration runner. Applies every *.sql file under ../../supabase/migrations/
 * in lexical order, tracking which have run in a `schema_migrations` table.
 *
 * Why not drizzle-kit push? We write migrations by hand (RLS/grants/triggers are first-class),
 * so drizzle's schema-diffing doesn't apply. This runner is ~40 lines and does exactly what
 * we need — nothing more.
 *
 * Usage:  pnpm db:migrate
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { config } from 'dotenv';
import postgres from 'postgres';

config({ path: '.env.local' });
config({ path: '.env' });

const MIGRATIONS_DIR = path.resolve(process.cwd(), '../../supabase/migrations');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL not set. Copy .env.example → .env.local.');

  const sql = postgres(url, { max: 1, prepare: false });

  await sql`
    create table if not exists schema_migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    )
  `;

  const applied = new Set<string>(
    (await sql<{ filename: string }[]>`select filename from schema_migrations`).map(
      (r) => r.filename,
    ),
  );

  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();

  let ran = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const body = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    process.stdout.write(`▶ applying ${file} … `);
    try {
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into schema_migrations (filename) values (${file})`;
      });
      process.stdout.write('✓\n');
      ran += 1;
    } catch (err) {
      process.stdout.write('✗\n');
      throw err;
    }
  }

  console.log(ran === 0 ? '✓ no pending migrations' : `✓ applied ${ran} migration(s)`);
  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
