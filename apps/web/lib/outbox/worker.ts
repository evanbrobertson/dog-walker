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
    case 'invoice_ninja_client_upsert': {
      const created = payload.id
        ? await invoiceNinja.updateClient(payload.id as string, payload.input as never)
        : await invoiceNinja.createClient(payload.input as never);
      // Write the hashed client id back onto the primary billing contact so future
      // invoice-creates can reference it. Matched by aggregate (household id).
      if (row.aggregate_type === 'household') {
        await db.execute(
          sql`update public.humans
              set invoice_ninja_client_id = ${created.data.id}
              where household_id = ${row.aggregate_id}
                and is_primary_billing_contact = true`,
        );
      }
      return;
    }
    case 'invoice_ninja_invoice_create': {
      // Resolve the billing client id from the household's primary billing contact.
      const householdId = payload.householdId as string;
      const walkIds = (payload.walkIds ?? []) as string[];
      const billingCycleId = payload.billingCycleId as string;

      const clientRows = (await db.execute(
        sql`select h.invoice_ninja_client_id as id
            from public.humans h
            where h.household_id = ${householdId}
              and h.is_primary_billing_contact = true
              and h.invoice_ninja_client_id is not null
            limit 1`,
      )) as unknown as Array<{ id: string }>;
      const inClientId = clientRows[0]?.id;
      if (!inClientId) {
        throw new Error(
          `No Invoice Ninja client_id for household ${householdId} — re-run the client_upsert first`,
        );
      }

      // Build line items: one row per walk.
      const walkRows = (await db.execute(
        sql`select w.id, w.scheduled_at, w.price_cents, st.name
            from public.walks w
            join public.service_types st on st.id = w.service_type_id
            where w.id = any(${sql`array[${sql.join(
              walkIds.map((id) => sql`${id}`),
              sql`,`,
            )}]::uuid[]`})`,
      )) as unknown as Array<{
        id: string;
        scheduled_at: string;
        price_cents: number;
        name: string;
      }>;

      const lineItems = walkRows.map((w) => ({
        product_key: w.name,
        notes: new Date(w.scheduled_at).toLocaleDateString('en-CA'),
        cost: w.price_cents / 100,
        quantity: 1,
      }));

      const invoice = await invoiceNinja.createInvoice({
        client_id: inClientId,
        line_items: lineItems,
        po_number: billingCycleId, // our own dedup key
      });

      await db.execute(sql`
        update public.billing_cycles
          set invoice_ninja_invoice_id = ${invoice.data.id},
              status = 'sent',
              sent_at = now()
          where id = ${billingCycleId}
      `);

      // Trigger email immediately after creation.
      await invoiceNinja.emailInvoice(invoice.data.id);
      return;
    }
    case 'invoice_ninja_invoice_email':
      await invoiceNinja.emailInvoice(payload.hashId as string);
      return;
    case 'push_notify': {
      // Push payload carries either userId (single user) or householdId (fan out).
      const note = payload.notification as Parameters<typeof sendPush>[1];
      if (payload.userId) {
        await sendPush(payload.userId as string, note);
        return;
      }
      if (payload.householdId) {
        const rows = (await db.execute(
          sql`select auth_user_id from public.humans
              where household_id = ${payload.householdId}
                and auth_user_id is not null`,
        )) as unknown as Array<{ auth_user_id: string }>;
        await Promise.all(rows.map((r) => sendPush(r.auth_user_id, note)));
      }
      return;
    }
    default: {
      const exhaustive: never = op;
      throw new Error(`Unknown outbox op: ${exhaustive as string}`);
    }
  }
}
