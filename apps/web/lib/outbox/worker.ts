/**
 * Outbox drain worker. Reads pending rows from `app.outbox_events`, dispatches to the
 * correct external API via typed clients, and marks delivered or increments attempts.
 *
 * Invoked by:
 *   - A cron handler at /api/cron/drain (every minute)
 *   - Manually after mutations that need immediate delivery
 *
 * Retry policy: exponential backoff (1s, 5s, 30s, 2min, 10min, 1h) via `available_at`.
 * After 10 attempts, the row is moved to `app.outbox_dead` and surfaces in /admin/sync-health.
 */
import 'server-only';
import { sql } from 'drizzle-orm';

import { calClient } from '@/lib/cal/client';
import { db } from '@/lib/db/client';
import { invoiceNinja } from '@/lib/invoice-ninja/client';
import { sendPush } from '@/lib/push/send';

import type { OutboxOp } from './writer';

const MAX_ATTEMPTS = 10;
const BACKOFFS_SECONDS = [1, 5, 30, 120, 600, 3600, 3600, 3600, 3600, 3600];

interface OutboxRow {
  id: string;
  aggregate_type: string;
  aggregate_id: string;
  op: OutboxOp;
  payload: Record<string, unknown>;
  attempts: number;
}

export async function drainOnce(batchSize = 25): Promise<{ processed: number; failed: number }> {
  let processed = 0;
  let failed = 0;

  const rows = (await db.execute(
    sql`select id, aggregate_type, aggregate_id, op, payload, attempts
        from app.outbox_events
        where delivered_at is null and available_at <= now()
        order by available_at asc
        limit ${batchSize}
        for update skip locked`,
  )) as unknown as OutboxRow[];

  for (const row of rows) {
    try {
      await dispatch(row);
      await db.execute(sql`update app.outbox_events set delivered_at = now() where id = ${row.id}`);
      processed += 1;
    } catch (err) {
      failed += 1;
      const nextAttempts = row.attempts + 1;
      const msg = err instanceof Error ? err.message : String(err);

      if (nextAttempts >= MAX_ATTEMPTS) {
        await db.execute(sql`
          with moved as (
            delete from app.outbox_events where id = ${row.id} returning *
          )
          insert into app.outbox_dead select * from moved
        `);
      } else {
        const backoff = BACKOFFS_SECONDS[nextAttempts] ?? 3600;
        await db.execute(sql`
          update app.outbox_events
          set attempts = ${nextAttempts},
              last_error = ${msg.slice(0, 500)},
              available_at = now() + (interval '1 second') * ${backoff}
          where id = ${row.id}
        `);
      }
    }
  }

  return { processed, failed };
}

async function dispatch(row: OutboxRow): Promise<void> {
  const { op, payload } = row;
  switch (op) {
    case 'cal_booking_create':
      await calClient.createBooking(payload as Parameters<typeof calClient.createBooking>[0]);
      return;
    case 'cal_booking_cancel':
      await calClient.cancelBooking(payload.uid as string, payload.reason as string | undefined);
      return;
    case 'cal_booking_reschedule':
      await calClient.rescheduleBooking(payload.uid as string, payload.newStart as string);
      return;
    case 'cal_event_type_upsert':
      await calClient.upsertEventType(payload as Parameters<typeof calClient.upsertEventType>[0]);
      return;
    case 'invoice_ninja_client_upsert':
      if (payload.id) {
        await invoiceNinja.updateClient(payload.id as string, payload.input as never);
      } else {
        await invoiceNinja.createClient(payload.input as never);
      }
      return;
    case 'invoice_ninja_invoice_create':
      await invoiceNinja.createInvoice(payload as Parameters<typeof invoiceNinja.createInvoice>[0]);
      return;
    case 'invoice_ninja_invoice_email':
      await invoiceNinja.emailInvoice(payload.hashId as string);
      return;
    case 'push_notify':
      await sendPush(
        payload.userId as string,
        payload.notification as Parameters<typeof sendPush>[1],
      );
      return;
    default: {
      const exhaustive: never = op;
      throw new Error(`Unknown outbox op: ${exhaustive as string}`);
    }
  }
}
