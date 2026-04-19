/**
 * Drain the webhook inbox — applies Invoice Ninja payment/overdue/sent events and
 * Cal.com cancel/reschedule events to domain state. Run every minute:
 *
 *   [Timer]
 *   OnCalendar=minutely
 */
import { type NextRequest, NextResponse } from 'next/server';

import { processInbox } from '@/lib/domain/webhook-processor';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = request.headers.get('authorization');
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const result = await processInbox();
  return NextResponse.json(result);
}

export const GET = POST;
