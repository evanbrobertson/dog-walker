import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';

import { ActiveWalk } from '@/components/walker/active-walk';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Active walk' };
export const dynamic = 'force-dynamic';

export default async function ActiveWalkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [row] = await db
    .select({ walk: schema.walks, household: schema.households })
    .from(schema.walks)
    .innerJoin(schema.households, eq(schema.walks.householdId, schema.households.id))
    .where(eq(schema.walks.id, id));
  if (!row) notFound();

  return (
    <ActiveWalk
      walkId={row.walk.id}
      householdName={row.household.name}
      startedAt={row.walk.startedAt?.toISOString() ?? null}
      plannedDurationMinutes={row.walk.durationMinutes}
    />
  );
}
