import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';

import { ReportForm } from '@/components/walker/report-form';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Walk report' };
export const dynamic = 'force-dynamic';

export default async function WalkerReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [row] = await db
    .select({ walk: schema.walks, household: schema.households })
    .from(schema.walks)
    .innerJoin(schema.households, eq(schema.walks.householdId, schema.households.id))
    .where(eq(schema.walks.id, id));
  if (!row) notFound();

  return <ReportForm walkId={row.walk.id} householdName={row.household.name} />;
}
