/**
 * Sunday 22:00 local operator time. Schedule via systemd timer:
 *
 *   [Timer]
 *   OnCalendar=Sun *-*-* 22:00:00
 */
import { type NextRequest, NextResponse } from 'next/server';

import { runWeeklyBilling } from '@/lib/domain/billing';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = request.headers.get('authorization');
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const result = await runWeeklyBilling();
  return NextResponse.json(result);
}

export const GET = POST;
