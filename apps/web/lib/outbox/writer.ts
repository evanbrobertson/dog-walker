/**
 * Transactional outbox writer.
 *
 * Call this from any server action / API route that mutates domain state and needs to
 * mirror the change to Cal or Invoice Ninja. The write happens in the SAME transaction
 * as the domain change via Drizzle, so either both succeed or both roll back.
 *
 * The actual network call to Cal/IN happens later in a drain worker (see worker.ts).
 * This keeps request latency low and makes retries easy — if we crash after the commit,
 * the outbox row survives and gets re-attempted.
 */
import 'server-only';
import { sql } from 'drizzle-orm';
import type { PgTransaction } from 'drizzle-orm/pg-core';

export type OutboxOp =
  | 'cal_booking_create'
  | 'cal_booking_cancel'
  | 'cal_booking_reschedule'
  | 'cal_event_type_upsert'
  | 'invoice_ninja_client_upsert'
  | 'invoice_ninja_invoice_create'
  | 'invoice_ninja_invoice_email'
  | 'push_notify';

export interface OutboxPayload {
  aggregateType: 'household' | 'walk' | 'billing_cycle' | 'standing_order' | 'service_type';
  aggregateId: string;
  op: OutboxOp;
  payload: Record<string, unknown>;
}

// biome-ignore lint/suspicious/noExplicitAny: drizzle transaction type varies by query builder
type Tx = PgTransaction<any, any, any>;

export async function enqueue(tx: Tx, event: OutboxPayload): Promise<void> {
  await tx.execute(
    sql`insert into app.outbox_events (aggregate_type, aggregate_id, op, payload)
        values (${event.aggregateType}, ${event.aggregateId}, ${event.op}, ${JSON.stringify(event.payload)}::jsonb)`,
  );
}
