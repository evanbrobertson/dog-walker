import { sql } from 'drizzle-orm';
/**
 * Register a Web Push subscription against the current authenticated user.
 * Idempotent — if an existing endpoint is re-submitted, we update keys + last_seen_at.
 */
import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { getSession } from '@/lib/auth/session';
import { db } from '@/lib/db/client';

export const runtime = 'nodejs';

const subscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
  expirationTime: z.number().nullable().optional(),
});

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const parsed = subscriptionSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid subscription' }, { status: 400 });
  }
  const sub = parsed.data;
  const userAgent = request.headers.get('user-agent') ?? null;

  await db.execute(sql`
    insert into public.push_subscriptions (auth_user_id, endpoint, p256dh, auth, user_agent)
    values (${session.userId}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth}, ${userAgent})
    on conflict (endpoint) do update
      set auth_user_id = excluded.auth_user_id,
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          user_agent = excluded.user_agent,
          last_seen_at = now()
  `);

  return NextResponse.json({ ok: true });
}
