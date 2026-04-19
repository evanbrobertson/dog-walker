/**
 * Run every *.test.sql file under supabase/tests/ and summarise results.
 *
 * pgTAP emits TAP output as text rows. We use the `pg` driver because its multi-statement
 * query mode returns an array of QueryResult objects — one per statement — so we can see
 * each `select ok(...)` output plus the final `select * from finish()` summary.
 *
 * `\i` and other psql meta-commands are not supported over the wire; helpers.sql is
 * applied once at startup and stripped from test bodies at runtime.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { config } from 'dotenv';
import pg from 'pg';

config({ path: '.env.local' });
config({ path: '.env' });

const TESTS_DIR = path.resolve(process.cwd(), '../../supabase/tests');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL not set.');

  const client = new pg.Client({ connectionString: url });
  await client.connect();

  await client.query('create extension if not exists pgtap');
  const helpers = await readFile(path.join(TESTS_DIR, 'helpers.sql'), 'utf8');
  await client.query(helpers);

  const files = (await readdir(TESTS_DIR)).filter((f) => f.endsWith('.test.sql')).sort();

  let totalFailed = 0;
  let totalPassed = 0;

  for (const file of files) {
    const body = (await readFile(path.join(TESTS_DIR, file), 'utf8'))
      .split('\n')
      .filter((line) => !line.trim().startsWith('\\'))
      .join('\n');

    console.log(`\n── ${file} ─────────────────────────────────`);

    try {
      // `pg`'s default query() returns an array of results for multi-statement queries.
      const result = await client.query({ text: body, rowMode: 'array' });
      const resultsArray: pg.QueryResult[] = Array.isArray(result) ? result : [result];

      let fileFailed = 0;
      let filePassed = 0;
      for (const r of resultsArray) {
        if (!r.rows) continue;
        for (const row of r.rows) {
          const line = Array.isArray(row) ? row[0] : Object.values(row as object)[0];
          if (typeof line !== 'string') continue;
          const trimmed = line.trim();
          if (!trimmed) continue;
          console.log(`  ${trimmed}`);
          if (trimmed.startsWith('not ok')) fileFailed += 1;
          else if (trimmed.startsWith('ok ')) filePassed += 1;
        }
      }

      totalFailed += fileFailed;
      totalPassed += filePassed;
      if (fileFailed > 0) {
        console.error(`  ✗ ${fileFailed} failing assertion(s) in ${file}`);
      } else {
        console.log(`  ✓ ${filePassed} assertion(s) passed`);
      }
    } catch (err) {
      console.error(`  ✗ ${file} threw:`, err instanceof Error ? err.message : err);
      totalFailed += 1;
    }
  }

  await client.end();
  console.log('\n── summary ──────────────────────────────────');
  console.log(`  passed: ${totalPassed}`);
  console.log(`  failed: ${totalFailed}`);
  if (totalFailed > 0) process.exit(1);
  console.log('\n✓ all pgTAP tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
