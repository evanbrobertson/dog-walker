import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { ReportCard } from '@/components/report-card/report-card';
import { Button } from '@/components/ui/button';
import { requireOwner } from '@/lib/auth/session';
import { db, schema } from '@/lib/db/client';
import { and, eq } from 'drizzle-orm';

export const metadata = { title: 'Walk report' };
export const dynamic = 'force-dynamic';

export default async function WalkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireOwner();
  if (!session.householdId) redirect('/login');

  const [walk] = await db
    .select()
    .from(schema.walks)
    .where(and(eq(schema.walks.id, id), eq(schema.walks.householdId, session.householdId)));
  if (!walk) notFound();

  const [report] = await db
    .select()
    .from(schema.visitReports)
    .where(eq(schema.visitReports.walkId, walk.id));

  // Mark as read the moment the owner opens it.
  if (report && !report.readByOwnerAt) {
    await db
      .update(schema.visitReports)
      .set({ readByOwnerAt: new Date() })
      .where(eq(schema.visitReports.id, report.id));
    revalidatePath('/app');
    revalidatePath('/app/walks');
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-10">
      <p className="text-xs text-muted-foreground">
        <Link href="/app/walks" className="hover:underline">
          ← All walks
        </Link>
      </p>

      {report ? (
        <ReportCard walk={walk} report={report} />
      ) : (
        <div className="rounded-md border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          The walk is {walk.status}. We&apos;ll send the full report when it&apos;s done.
        </div>
      )}

      <div className="flex justify-center pt-4">
        <Button asChild variant="outline">
          <Link href="/app/walks">Back to walks</Link>
        </Button>
      </div>
    </div>
  );
}
