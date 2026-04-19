import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireOwner } from '@/lib/auth/session';
import { db, schema } from '@/lib/db/client';
import { desc, eq } from 'drizzle-orm';

export const metadata = { title: 'Walks' };
export const dynamic = 'force-dynamic';

export default async function WalksPage() {
  const session = await requireOwner();
  if (!session.householdId) return null;

  const walks = await db
    .select({
      walk: schema.walks,
      reportId: schema.visitReports.id,
      readByOwnerAt: schema.visitReports.readByOwnerAt,
      photoCount: schema.visitReports.photoUrls,
    })
    .from(schema.walks)
    .leftJoin(schema.visitReports, eq(schema.visitReports.walkId, schema.walks.id))
    .where(eq(schema.walks.householdId, session.householdId))
    .orderBy(desc(schema.walks.scheduledAt))
    .limit(50);

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pb-8 pt-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Walks</h1>
        <p className="text-sm text-muted-foreground">{walks.length} recent</p>
      </header>

      <div className="space-y-2">
        {walks.map(({ walk, reportId, readByOwnerAt, photoCount }) => {
          const hasReport = !!reportId;
          const hasUnread = hasReport && !readByOwnerAt;
          return (
            <Link key={walk.id} href={`/app/walks/${walk.id}`}>
              <Card className="transition-colors hover:bg-muted/50">
                <CardHeader className="flex flex-row items-start justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      {new Date(walk.scheduledAt).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </CardTitle>
                    <CardDescription>
                      {new Date(walk.scheduledAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {walk.durationMinutes} min
                    </CardDescription>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={walk.status === 'completed' ? 'success' : 'secondary'}>
                      {walk.status}
                    </Badge>
                    {hasUnread ? <Badge variant="accent">New report</Badge> : null}
                  </div>
                </CardHeader>
                {hasReport && photoCount ? (
                  <CardContent className="text-xs text-muted-foreground">
                    📸 {photoCount.length ?? 0} photo(s)
                  </CardContent>
                ) : null}
              </Card>
            </Link>
          );
        })}
        {walks.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">
            Your walks will show up here after your first one is booked.
          </p>
        ) : null}
      </div>
    </div>
  );
}
