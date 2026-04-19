/**
 * Weekly-in-arrears billing.
 *
 * Algorithm (runs every Sunday 22:00 local operator time):
 *   1. For each household with at least one `completed` walk in
 *      [last Monday 00:00, last Sunday 23:59]:
 *   2. UPSERT a BillingCycle with UNIQUE(household_id, period_start). This is
 *      the load-bearing idempotency guarantee — a cron that runs twice still
 *      produces exactly one invoice per household per week.
 *   3. Attach all not-yet-billed completed walks in that window.
 *   4. Enqueue an outbox `invoice_ninja_invoice_create` event carrying the
 *      line items and billing_cycle_id. The drain worker makes the actual
 *      API call to Invoice Ninja.
 *
 * Proration for mid-week cancellations: walks are discrete billable units —
 * we sum up what actually completed; no percentages needed.
 */
import 'server-only';
import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';

import { db, schema } from '@/lib/db/client';
import { enqueue } from '@/lib/outbox/writer';

export interface WeeklyBillingResult {
  cyclesCreated: number;
  walksBilled: number;
  totalsByCycle: Array<{ billingCycleId: string; householdId: string; totalCents: number }>;
}

/**
 * Bill the week ending on the provided Sunday (default: most recent past Sunday, local UTC).
 */
export async function runWeeklyBilling(periodEnd?: Date): Promise<WeeklyBillingResult> {
  const end = endOfSundayUtc(periodEnd ?? lastSunday(new Date()));
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000 + 1);

  // Find households with at least one completed, unbilled walk in the window.
  const candidates = (await db
    .select({
      householdId: schema.walks.householdId,
      totalCents: sql<number>`coalesce(sum(${schema.walks.priceCents}), 0)::int`,
      walkCount: sql<number>`count(*)::int`,
    })
    .from(schema.walks)
    .where(
      and(
        eq(schema.walks.status, 'completed'),
        isNull(schema.walks.billingCycleId),
        gte(schema.walks.scheduledAt, start),
        lt(schema.walks.scheduledAt, new Date(end.getTime() + 1)),
      ),
    )
    .groupBy(schema.walks.householdId)) as Array<{
    householdId: string;
    totalCents: number;
    walkCount: number;
  }>;

  const totalsByCycle: WeeklyBillingResult['totalsByCycle'] = [];
  let cyclesCreated = 0;
  let walksBilled = 0;

  for (const candidate of candidates) {
    const created = await db.transaction(async (tx) => {
      // 1) Create (or no-op) the BillingCycle. UNIQUE(household_id, period_start)
      //    prevents doubles; we then read-back the existing cycle if there was one.
      const inserted = await tx
        .insert(schema.billingCycles)
        .values({
          householdId: candidate.householdId,
          periodStart: isoDate(start),
          periodEnd: isoDate(end),
          totalCents: candidate.totalCents,
          status: 'draft',
        })
        .onConflictDoNothing({
          target: [schema.billingCycles.householdId, schema.billingCycles.periodStart],
        })
        .returning({ id: schema.billingCycles.id });

      let cycleId: string | undefined = inserted[0]?.id;
      const didCreate = !!cycleId;

      if (!cycleId) {
        const existing = await tx
          .select({ id: schema.billingCycles.id })
          .from(schema.billingCycles)
          .where(
            and(
              eq(schema.billingCycles.householdId, candidate.householdId),
              eq(schema.billingCycles.periodStart, isoDate(start)),
            ),
          );
        cycleId = existing[0]?.id;
      }

      if (!cycleId) return null;

      // 2) Attach walks to the cycle (only those not yet attached).
      const attached = await tx
        .update(schema.walks)
        .set({ billingCycleId: cycleId })
        .where(
          and(
            eq(schema.walks.householdId, candidate.householdId),
            eq(schema.walks.status, 'completed'),
            isNull(schema.walks.billingCycleId),
            gte(schema.walks.scheduledAt, start),
            lt(schema.walks.scheduledAt, new Date(end.getTime() + 1)),
          ),
        )
        .returning({ id: schema.walks.id, priceCents: schema.walks.priceCents });

      if (attached.length === 0) return didCreate ? { cycleId, attachedCount: 0 } : null;

      // 3) Enqueue IN invoice creation. The drain worker resolves
      //    Invoice Ninja client_id from humans.invoice_ninja_client_id.
      await enqueue(tx, {
        aggregateType: 'billing_cycle',
        aggregateId: cycleId,
        op: 'invoice_ninja_invoice_create',
        payload: {
          billingCycleId: cycleId,
          householdId: candidate.householdId,
          periodStart: isoDate(start),
          periodEnd: isoDate(end),
          totalCents: attached.reduce((n, w) => n + w.priceCents, 0),
          walkIds: attached.map((w) => w.id),
        },
      });

      return { cycleId, attachedCount: attached.length };
    });

    if (created) {
      cyclesCreated += 1;
      walksBilled += created.attachedCount;
      totalsByCycle.push({
        billingCycleId: created.cycleId,
        householdId: candidate.householdId,
        totalCents: candidate.totalCents,
      });
    }
  }

  return { cyclesCreated, walksBilled, totalsByCycle };
}

function lastSunday(reference: Date): Date {
  const d = new Date(reference);
  const offset = d.getUTCDay(); // 0 = Sunday
  d.setUTCDate(d.getUTCDate() - offset);
  return d;
}

function endOfSundayUtc(sunday: Date): Date {
  const d = new Date(sunday);
  d.setUTCHours(23, 59, 59, 999);
  return d;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
