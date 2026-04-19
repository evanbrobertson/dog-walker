'use server';

import { sql } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { db, schema } from '@/lib/db/client';
import { enqueue } from '@/lib/outbox/writer';

const bookingSchema = z.object({
  pet_name: z.string().min(1).max(60),
  pet_breed: z.string().max(60).optional(),
  pet_temperament: z.string().max(500).optional(),
  pet_medical: z.string().max(500).optional(),

  owner_name: z.string().min(1).max(80),
  owner_email: z.string().email(),
  owner_phone: z.string().max(30).optional(),

  address: z.string().min(1).max(200),
  access_notes: z.string().max(500).optional(),

  service_type_id: z.string().uuid(),
  cadence: z.enum(['one_off', 'weekly']),
  preferred_days: z
    .string()
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean)
        : [],
    ),
  preferred_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  one_off_datetime: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

export async function submitBooking(formData: FormData): Promise<void> {
  const raw = Object.fromEntries(formData);
  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    redirect(`/book?error=${encodeURIComponent(issue?.message ?? 'invalid-input')}`);
  }
  const data = parsed.data;

  // Resolve service type for pricing + Cal event type reference.
  const serviceRows = await db
    .select()
    .from(schema.serviceTypes)
    .where(sql`${schema.serviceTypes.id} = ${data.service_type_id}`);
  const service = serviceRows[0];
  if (!service) redirect('/book?error=service-not-found');

  // All booking mutations run in a single transaction. If any external sync fails later,
  // the outbox row retries — we never leave the DB half-written.
  const bookingResult = await db.transaction(async (tx) => {
    const [household] = await tx
      .insert(schema.households)
      .values({
        name: data.owner_name,
        address: data.address,
        accessNotes: data.access_notes ?? null,
      })
      .returning({ id: schema.households.id });
    if (!household) throw new Error('Failed to insert household');

    await tx.insert(schema.humans).values({
      householdId: household.id,
      name: data.owner_name,
      email: data.owner_email,
      phone: data.owner_phone ?? null,
      isPrimaryBillingContact: true,
    });

    const [pet] = await tx
      .insert(schema.pets)
      .values({
        householdId: household.id,
        name: data.pet_name,
        breed: data.pet_breed ?? null,
        temperamentNotes: data.pet_temperament ?? null,
        medicalNotes: data.pet_medical ?? null,
      })
      .returning({ id: schema.pets.id });
    if (!pet) throw new Error('Failed to insert pet');

    let standingOrderId: string | null = null;

    if (data.cadence === 'weekly') {
      const [order] = await tx
        .insert(schema.standingOrders)
        .values({
          householdId: household.id,
          serviceTypeId: service.id,
          recurrence: {
            days: data.preferred_days,
            time: data.preferred_time ?? '11:00',
          },
          startDate: new Date().toISOString().slice(0, 10),
          priceCents: service.defaultPriceCents,
          status: 'active',
          notes: data.notes ?? null,
        })
        .returning({ id: schema.standingOrders.id });
      if (!order) throw new Error('Failed to insert standing order');
      standingOrderId = order.id;

      await tx.insert(schema.standingOrderPets).values({
        standingOrderId: order.id,
        petId: pet.id,
      });
    } else {
      const scheduledAt = new Date(data.one_off_datetime ?? Date.now() + 24 * 3600_000);
      const [walk] = await tx
        .insert(schema.walks)
        .values({
          householdId: household.id,
          serviceTypeId: service.id,
          scheduledAt,
          durationMinutes: service.durationMinutes,
          priceCents: service.defaultPriceCents,
          status: 'scheduled',
        })
        .returning({ id: schema.walks.id });
      if (!walk) throw new Error('Failed to insert walk');
      await tx.insert(schema.walkPets).values({ walkId: walk.id, petId: pet.id });

      await enqueue(tx, {
        aggregateType: 'walk',
        aggregateId: walk.id,
        op: 'cal_booking_create',
        payload: {
          eventTypeId: service.calEventTypeId,
          start: scheduledAt.toISOString(),
          attendee: {
            name: data.owner_name,
            email: data.owner_email,
            timeZone: 'America/Toronto',
          },
          metadata: { walkId: walk.id },
        },
      });
    }

    // Always create an Invoice Ninja client for the household so billing can run later.
    await enqueue(tx, {
      aggregateType: 'household',
      aggregateId: household.id,
      op: 'invoice_ninja_client_upsert',
      payload: {
        input: {
          name: data.owner_name,
          contacts: [
            {
              first_name: data.owner_name.split(' ')[0],
              last_name: data.owner_name.split(' ').slice(1).join(' ') || undefined,
              email: data.owner_email,
              phone: data.owner_phone,
              is_primary: true,
            },
          ],
          address1: data.address,
        },
      },
    });

    return { householdId: household.id, standingOrderId };
  });

  redirect(`/book/confirmed?household=${bookingResult.householdId}`);
}
