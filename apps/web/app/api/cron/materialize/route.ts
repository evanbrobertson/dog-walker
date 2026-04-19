/**
 * Nightly standing-order → walk materialization. Schedule via systemd timer:
 *
 *   [Service]
 *   ExecStart=/usr/bin/curl -fsS -X POST \
 *     -H "Authorization: Bearer ${CRON_SECRET}" \
 *     https://walkingbusiness.com/api/cron/materialize
 *
 *   [Timer]
 *   OnCalendar=*-*-* 02:00:00
 */
import { type NextRequest, NextResponse } from 'next/server';

import { materializeStandingOrders } from '@/lib/domain/materialize';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = request.headers.get('authorization');
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const result = await materializeStandingOrders();
  return NextResponse.json(result);
}

export const GET = POST;
