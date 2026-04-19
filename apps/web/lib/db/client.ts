/**
 * Server-only Drizzle client. Reads DATABASE_URL from validated env.
 *
 * Uses postgres.js with a small pool; we keep a module-level cache so hot-reload
 * in dev doesn't exhaust connections.
 */
import 'server-only';

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { env } from '@/lib/env';

import * as schema from './schema';

const globalForDb = globalThis as unknown as {
  pg?: ReturnType<typeof postgres>;
};

export const pg =
  globalForDb.pg ??
  postgres(env.DATABASE_URL, {
    max: 10,
    idle_timeout: 30,
    prepare: false, // compatible with pgbouncer/supavisor in transaction mode
  });

if (env.NODE_ENV !== 'production') globalForDb.pg = pg;

export const db = drizzle(pg, { schema, logger: env.NODE_ENV === 'development' });
export { schema };
