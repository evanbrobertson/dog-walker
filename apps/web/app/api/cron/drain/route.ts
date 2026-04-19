/**
 * Outbox drain cron. Invoke via systemd timer on the VPS (or any HTTP cron).
 * Auth: shared secret Bearer token matching env CRON_SECRET.
 */
import { type NextRequest, NextResponse } from 'next/server';

import { env } from '@/lib/env';
import { drainOnce } from '@/lib/outbox/worker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const auth = request.headers.get('authorization');
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const result = await drainOnce();
  return NextResponse.json(result);
}

export async function GET(request: NextRequest) {
  return POST(request); // convenience for curl without -X POST
}
