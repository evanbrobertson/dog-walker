import { config } from 'dotenv';
import type { Config } from 'drizzle-kit';

config({ path: '.env.local' });
config({ path: '.env' });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.warn(
    '⚠️  DATABASE_URL not set — drizzle-kit commands will fail. Copy .env.example to .env.local.',
  );
}

export default {
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: databaseUrl ?? 'postgres://postgres:postgres@localhost:54322/app' },
  verbose: true,
  strict: true,
} satisfies Config;
