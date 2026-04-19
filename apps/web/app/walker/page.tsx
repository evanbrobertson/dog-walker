import { and, asc, eq, gte, lt } from 'drizzle-orm';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Today' };
export const dynamic = 'force-dynamic';

export default async function WalkerTodayPage() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

  const walks = await db
    .select({
      walk: schema.walks,
      household: schema.households,
    })
    .from(schema.walks)
    .innerJoin(schema.households, eq(schema.walks.householdId, schema.households.id))
    .where(and(gte(schema.walks.scheduledAt, startOfDay), lt(schema.walks.scheduledAt, endOfDay)))
    .orderBy(asc(schema.walks.scheduledAt));

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pb-8 pt-10">
      <header>
        <p className="text-xs text-muted-foreground">
          {startOfDay.toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        </p>
        <h1 className="font-display text-3xl tracking-tight">Today&apos;s walks</h1>
        <p className="text-sm text-muted-foreground">{walks.length} scheduled</p>
      </header>

      <div className="space-y-3">
        {walks.map(({ walk, household }) => (
          <Link key={walk.id} href={`/walker/walks/${walk.id}`}>
            <Card className="transition-colors hover:bg-muted/50">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      {new Date(walk.scheduledAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </CardTitle>
                    <CardDescription>
                      {household.name} · {walk.durationMinutes} min
                    </CardDescription>
                  </div>
                  <WalkStatusBadge status={walk.status} />
                </div>
              </CardHeader>
              {household.address ? (
                <CardContent className="pt-0 text-xs text-muted-foreground">
                  📍 {household.address}
                </CardContent>
              ) : null}
            </Card>
          </Link>
        ))}
        {walks.length === 0 ? (
          <p className="pt-12 text-center text-sm text-muted-foreground">
            Nothing on today&apos;s schedule.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function WalkStatusBadge({ status }: { status: string }) {
  const variant =
    status === 'completed'
      ? 'success'
      : status === 'in_progress' || status === 'en_route'
        ? 'accent'
        : status === 'cancelled' || status === 'no_show'
          ? 'destructive'
          : 'secondary';
  return <Badge variant={variant}>{status.replace('_', ' ')}</Badge>;
}
