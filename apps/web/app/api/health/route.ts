import { sql } from 'drizzle-orm';
/**
 * Uptime probe. Hit me every minute from Uptime Kuma and expect 200 + {"ok": true}.
 *
 * We do a minimal DB ping to prove the full stack is healthy, not just Next.js.
 */
import { NextResponse } from 'next/server';

import { db } from '@/lib/db/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = (await db.execute(sql`select 1 as ok`)) as unknown as Array<{ ok: number }>;
    return NextResponse.json(
      { ok: result[0]?.ok === 1, version: process.env.npm_package_version ?? 'dev' },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'unknown' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
