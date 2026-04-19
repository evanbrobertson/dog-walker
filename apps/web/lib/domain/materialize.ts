/**
 * Standing order → Walk materialization.
 *
 * For every active StandingOrder, ensure concrete Walk rows exist for the next 14 days
 * matching the recurrence pattern. Skip dates that have a `skip` exception. Apply
 * `reschedule` exceptions by moving scheduled_at to `new_datetime`.
 *
 * Idempotency: UNIQUE (standing_order_id, scheduled_at) means a second run is a no-op.
 * Every new Walk row also enqueues a `cal_booking_create` outbox event.
 */
import 'server-only';
import { and, eq, gte, lt } from 'drizzle-orm';

import { db, schema } from '@/lib/db/client';
import { enqueue } from '@/lib/outbox/writer';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_ORDER = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
type DayKey = (typeof DAY_ORDER)[number];

export interface MaterializeResult {
  walksCreated: number;
  outboxQueued: number;
  standingOrdersProcessed: number;
}

export async function materializeStandingOrders(daysAhead = 14): Promise<MaterializeResult> {
  const now = new Date();
  const horizon = new Date(now.getTime() + daysAhead * DAY_MS);

  const activeOrders = await db
    .select()
    .from(schema.standingOrders)
    .where(eq(schema.standingOrders.status, 'active'));

  let walksCreated = 0;
  let outboxQueued = 0;

  for (const order of activeOrders) {
    const exceptions = await db
      .select()
      .from(schema.standingOrderExceptions)
      .where(
        and(
          eq(schema.standingOrderExceptions.standingOrderId, order.id),
          gte(schema.standingOrderExceptions.exceptionDate, isoDate(now)),
          lt(schema.standingOrderExceptions.exceptionDate, isoDate(horizon)),
        ),
      );

    const skipDates = new Set(
      exceptions.filter((e) => e.type === 'skip').map((e) => e.exceptionDate),
    );
    const rescheduleMap = new Map(
      exceptions
        .filter((e) => e.type === 'reschedule' && e.newDatetime)
        .map((e) => [e.exceptionDate, e.newDatetime as Date]),
    );

    const service = await serviceFor(order.serviceTypeId);
    if (!service) continue;

    const petIds = (
      await db
        .select({ petId: schema.standingOrderPets.petId })
        .from(schema.standingOrderPets)
        .where(eq(schema.standingOrderPets.standingOrderId, order.id))
    ).map((r) => r.petId);

    const targetDays = new Set((order.recurrence?.days ?? []) as string[]);
    const [hh, mm] = (order.recurrence?.time ?? '11:00').split(':').map(Number) as [number, number];

    for (
      let cursor = new Date(now);
      cursor < horizon;
      cursor = new Date(cursor.getTime() + DAY_MS)
    ) {
      const dayKey: DayKey = DAY_ORDER[cursor.getDay()] as DayKey;
      if (!targetDays.has(dayKey)) continue;

      const dateIso = isoDate(cursor);
      if (skipDates.has(dateIso)) continue;

      const scheduledAt = (() => {
        const override = rescheduleMap.get(dateIso);
        if (override) return new Date(override);
        const d = new Date(cursor);
        d.setHours(hh, mm, 0, 0);
        return d;
      })();

      const inserted = await db.transaction(async (tx) => {
        const rows = await tx
          .insert(schema.walks)
          .values({
            householdId: order.householdId,
            standingOrderId: order.id,
            serviceTypeId: service.id,
            scheduledAt,
            durationMinutes: service.durationMinutes,
            priceCents: order.priceCents,
            status: 'scheduled',
          })
          .onConflictDoNothing({
            target: [schema.walks.standingOrderId, schema.walks.scheduledAt],
          })
          .returning({ id: schema.walks.id });

        if (rows.length === 0) return null;
        const walkId = rows[0]?.id;
        if (!walkId) return null;

        for (const petId of petIds) {
          await tx.insert(schema.walkPets).values({ walkId, petId }).onConflictDoNothing();
        }

        if (service.calEventTypeId) {
          await enqueue(tx, {
            aggregateType: 'walk',
            aggregateId: walkId,
            op: 'cal_booking_create',
            payload: {
              eventTypeId: service.calEventTypeId,
              start: scheduledAt.toISOString(),
              metadata: { walkId, standingOrderId: order.id, householdId: order.householdId },
            },
          });
        }
        return walkId;
      });

      if (inserted) {
        walksCreated += 1;
        if (service.calEventTypeId) outboxQueued += 1;
      }
    }
  }

  return { walksCreated, outboxQueued, standingOrdersProcessed: activeOrders.length };
}

async function serviceFor(id: string) {
  const [row] = await db.select().from(schema.serviceTypes).where(eq(schema.serviceTypes.id, id));
  return row ?? null;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
