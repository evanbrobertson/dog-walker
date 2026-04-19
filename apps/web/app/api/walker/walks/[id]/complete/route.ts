import { and, eq } from 'drizzle-orm';
/**
 * Commit a walk: mark status = completed, create VisitReport, enqueue outbox push
 * to the owner.
 *
 * Idempotent on `walkId`: if a VisitReport already exists, the request is a no-op
 * (report already submitted). The walker client's offline queue may re-drive this
 * endpoint multiple times after a network blip.
 *
 * Photo URLs are resolved from `clientId`s the client already uploaded via
 * /api/walker/upload. We re-derive the storage path per environment.
 */
import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { db, schema } from '@/lib/db/client';
import { env } from '@/lib/env';
import { enqueue } from '@/lib/outbox/writer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  endedAt: z.string().datetime(),
  routePolyline: z.string().default(''),
  flags: z.record(z.boolean()).default({}),
  note: z.string().nullable().optional(),
  photoClientIds: z.array(z.string()).default([]),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  const { endedAt, routePolyline, flags, note, photoClientIds } = parsed.data;

  const [walk] = await db.select().from(schema.walks).where(eq(schema.walks.id, id));
  if (!walk) return NextResponse.json({ error: 'walk not found' }, { status: 404 });

  const existing = await db
    .select()
    .from(schema.visitReports)
    .where(eq(schema.visitReports.walkId, id));
  if (existing.length > 0) {
    return NextResponse.json({ alreadyCommitted: true });
  }

  const photoUrls = photoClientIds.map((cid) =>
    env.NODE_ENV === 'production'
      ? `/storage/v1/object/public/walk-photos/walks/${id}/${cid}.jpg`
      : `/uploads/${id}/${cid}.jpg`,
  );

  await db.transaction(async (tx) => {
    await tx
      .update(schema.walks)
      .set({ status: 'completed', endedAt: new Date(endedAt) })
      .where(and(eq(schema.walks.id, id), eq(schema.walks.status, 'in_progress')));

    await tx.insert(schema.visitReports).values({
      walkId: id,
      photoUrls,
      routePolyline: routePolyline || null,
      flags,
      note: note ?? null,
    });

    await enqueue(tx, {
      aggregateType: 'walk',
      aggregateId: id,
      op: 'push_notify',
      payload: {
        // The owner push is resolved server-side during drain based on the walk's household.
        householdId: walk.householdId,
        notification: {
          title: 'New walk report 🐾',
          body: "Your pup's latest adventure is ready.",
          url: `/app/walks/${id}`,
          tag: `walk-${id}`,
        },
      },
    });
  });

  return NextResponse.json({ ok: true, photoCount: photoUrls.length });
}
