/**
 * Web Push sender. Uses the `web-push` npm library + our VAPID keys.
 *
 * Deletes subscriptions on 404/410 (Gone) — iOS aggressively expires them.
 */
import 'server-only';
import { sql } from 'drizzle-orm';
import webpush from 'web-push';

import { db } from '@/lib/db/client';
import { env } from '@/lib/env';
import { publicEnv } from '@/lib/env.client';

let configured = false;
function ensureConfigured() {
  if (configured) return;
  if (!env.VAPID_PRIVATE_KEY || !publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
    throw new Error(
      'VAPID keys not configured. Generate with `npx web-push generate-vapid-keys` and set ' +
        'VAPID_PRIVATE_KEY (server) + NEXT_PUBLIC_VAPID_PUBLIC_KEY (client).',
    );
  }
  webpush.setVapidDetails(
    env.VAPID_SUBJECT,
    publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY,
  );
  configured = true;
}

export interface PushNotification {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
}

export async function sendPush(authUserId: string, note: PushNotification): Promise<void> {
  ensureConfigured();

  const subs = (await db.execute(
    sql`select id, endpoint, p256dh, auth from public.push_subscriptions where auth_user_id = ${authUserId}`,
  )) as unknown as Array<{ id: string; endpoint: string; p256dh: string; auth: string }>;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(note),
          { TTL: 3600, urgency: 'normal' },
        );
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 410 || status === 404) {
          await db.execute(sql`delete from public.push_subscriptions where id = ${sub.id}`);
        } else {
          throw err;
        }
      }
    }),
  );
}
