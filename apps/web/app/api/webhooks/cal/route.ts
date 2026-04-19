import { sql } from 'drizzle-orm';
/**
 * Cal.com webhook handler.
 *
 * CRITICAL: Must be `runtime: 'nodejs'` (we use node:crypto for HMAC verification)
 * and the raw body MUST be read with .text() BEFORE any JSON parsing. If you call
 * request.json() first, the body bytes are consumed and the signature will never match.
 */
import { type NextRequest, NextResponse } from 'next/server';

import { verifyCalSignature } from '@/lib/cal/webhook';
import { db } from '@/lib/db/client';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const sig = request.headers.get('x-cal-signature-256');

  let valid = false;
  try {
    valid = verifyCalSignature(rawBody, sig);
  } catch {
    return NextResponse.json({ error: 'webhook secret not configured' }, { status: 500 });
  }
  if (!valid) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }

  type CalPayload = {
    triggerEvent?: string;
    payload?: { uid?: string; bookingId?: string | number };
  };
  const payload = JSON.parse(rawBody) as CalPayload;
  const providerEventId =
    payload?.payload?.uid ??
    (payload?.payload?.bookingId ? String(payload.payload.bookingId) : undefined) ??
    `cal-${Date.now()}`;

  // Dedupe: a retry posts the same providerEventId; UNIQUE constraint makes this a no-op.
  await db.execute(sql`
    insert into app.webhook_events (provider, provider_event_id, event_type, payload, signature_valid)
    values ('cal', ${providerEventId}, ${payload.triggerEvent ?? 'unknown'}, ${rawBody}::jsonb, true)
    on conflict (provider, provider_event_id) do nothing
  `);

  return NextResponse.json({ received: true });
}
