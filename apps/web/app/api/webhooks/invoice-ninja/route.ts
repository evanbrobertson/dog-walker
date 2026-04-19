import { sql } from 'drizzle-orm';
/**
 * Invoice Ninja webhook handler. Accepts both HMAC-signed bodies and URL-param-secret
 * authenticated requests (Invoice Ninja's self-host webhook story is less standardized).
 */
import { type NextRequest, NextResponse } from 'next/server';

import { db } from '@/lib/db/client';
import { verifyInvoiceNinjaSignature } from '@/lib/invoice-ninja/webhook';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const sig = request.headers.get('x-invoice-ninja-signature');
  const urlSecret = request.nextUrl.searchParams.get('secret');

  const valid = verifyInvoiceNinjaSignature(rawBody, sig, urlSecret);
  if (!valid) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }

  type InPayload = { event_type?: string; id?: string; data?: { id?: string } };
  const payload = JSON.parse(rawBody) as InPayload;
  const providerEventId = payload.id ?? payload.data?.id ?? `in-${Date.now()}`;

  await db.execute(sql`
    insert into app.webhook_events (provider, provider_event_id, event_type, payload, signature_valid)
    values ('invoice_ninja', ${providerEventId}, ${payload.event_type ?? 'unknown'}, ${rawBody}::jsonb, true)
    on conflict (provider, provider_event_id) do nothing
  `);

  return NextResponse.json({ received: true });
}
