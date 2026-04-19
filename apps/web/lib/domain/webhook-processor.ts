/**
 * Drains `app.webhook_events` that haven't been processed yet and applies them to
 * domain state. Idempotent — the provider+event_id UNIQUE on the table prevents
 * the same event being applied twice, and each handler uses WHERE clauses that
 * are themselves idempotent.
 */
import 'server-only';
import { eq, sql } from 'drizzle-orm';

import { db, schema } from '@/lib/db/client';

export interface ProcessResult {
  processed: number;
  failed: number;
}

interface WebhookRow {
  id: string;
  provider: 'cal' | 'invoice_ninja';
  provider_event_id: string;
  event_type: string;
  payload: unknown;
}

export async function processInbox(batchSize = 50): Promise<ProcessResult> {
  const rows = (await db.execute(
    sql`select id, provider, provider_event_id, event_type, payload
        from app.webhook_events
        where processed_at is null
        order by received_at asc
        limit ${batchSize}
        for update skip locked`,
  )) as unknown as WebhookRow[];

  let processed = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      if (row.provider === 'invoice_ninja') {
        await handleInvoiceNinja(row);
      } else if (row.provider === 'cal') {
        await handleCal(row);
      }
      await db.execute(
        sql`update app.webhook_events set processed_at = now(), processing_error = null where id = ${row.id}`,
      );
      processed += 1;
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message : String(err);
      await db.execute(
        sql`update app.webhook_events set processing_error = ${msg.slice(0, 500)} where id = ${row.id}`,
      );
    }
  }

  return { processed, failed };
}

async function handleInvoiceNinja(row: WebhookRow): Promise<void> {
  const payload = parseRawPayload(row.payload);
  const event = String(payload.event_type ?? row.event_type ?? '').toLowerCase();
  const invoice = (payload.data ?? payload) as Record<string, unknown>;
  const invoiceHashId = typeof invoice.id === 'string' ? invoice.id : null;
  if (!invoiceHashId) return;

  if (event.includes('paid') || event.includes('payment')) {
    await db
      .update(schema.billingCycles)
      .set({ status: 'paid', paidAt: new Date() })
      .where(eq(schema.billingCycles.invoiceNinjaInvoiceId, invoiceHashId));
  } else if (event.includes('late') || event.includes('overdue')) {
    await db
      .update(schema.billingCycles)
      .set({ status: 'overdue' })
      .where(eq(schema.billingCycles.invoiceNinjaInvoiceId, invoiceHashId));
  } else if (event.includes('sent')) {
    await db
      .update(schema.billingCycles)
      .set({ status: 'sent', sentAt: new Date() })
      .where(eq(schema.billingCycles.invoiceNinjaInvoiceId, invoiceHashId));
  }
}

async function handleCal(row: WebhookRow): Promise<void> {
  const payload = parseRawPayload(row.payload);
  const trigger = String(payload.triggerEvent ?? row.event_type ?? '').toUpperCase();
  const booking = (payload.payload ?? {}) as Record<string, unknown>;
  const uid = typeof booking.uid === 'string' ? booking.uid : null;
  if (!uid) return;

  if (trigger === 'BOOKING_CANCELLED') {
    await db
      .update(schema.walks)
      .set({ status: 'cancelled' })
      .where(eq(schema.walks.calBookingId, uid));
  } else if (trigger === 'BOOKING_RESCHEDULED') {
    const newStart =
      typeof booking.startTime === 'string'
        ? new Date(booking.startTime)
        : typeof booking.start === 'string'
          ? new Date(booking.start)
          : null;
    if (newStart && !Number.isNaN(newStart.getTime())) {
      await db
        .update(schema.walks)
        .set({ scheduledAt: newStart })
        .where(eq(schema.walks.calBookingId, uid));
    }
  }
}

function parseRawPayload(input: unknown): Record<string, unknown> {
  if (typeof input === 'string') {
    try {
      return JSON.parse(input) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (input && typeof input === 'object') return input as Record<string, unknown>;
  return {};
}
