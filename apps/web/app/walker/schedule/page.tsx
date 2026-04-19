import { and, asc, eq, gte, lt } from 'drizzle-orm';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'This week' };
export const dynamic = 'force-dynamic';

export default async function WalkerSchedulePage() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

  const walks = await db
    .select({ walk: schema.walks, household: schema.households })
    .from(schema.walks)
    .innerJoin(schema.households, eq(schema.walks.householdId, schema.households.id))
    .where(and(gte(schema.walks.scheduledAt, start), lt(schema.walks.scheduledAt, end)))
    .orderBy(asc(schema.walks.scheduledAt));

  const byDay = new Map<string, typeof walks>();
  for (const w of walks) {
    const key = new Date(w.walk.scheduledAt).toDateString();
    const bucket = byDay.get(key) ?? [];
    bucket.push(w);
    byDay.set(key, bucket);
  }

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pb-8 pt-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">This week</h1>
        <p className="text-sm text-muted-foreground">{walks.length} walks</p>
      </header>

      {Array.from(byDay.entries()).map(([day, dayWalks]) => (
        <section key={day} className="space-y-2">
          <h2 className="font-display text-lg">
            {new Date(day).toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
          </h2>
          {dayWalks.map(({ walk, household }) => (
            <Link key={walk.id} href={`/walker/walks/${walk.id}`}>
              <Card className="transition-colors hover:bg-muted/50">
                <CardHeader className="flex flex-row items-start justify-between">
                  <div>
                    <CardTitle className="text-base">
                      {new Date(walk.scheduledAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </CardTitle>
                    <CardDescription>{household.name}</CardDescription>
                  </div>
                  <Badge variant={walk.status === 'completed' ? 'success' : 'secondary'}>
                    {walk.status}
                  </Badge>
                </CardHeader>
                {household.address ? (
                  <CardContent className="pt-0 text-xs text-muted-foreground">
                    📍 {household.address}
                  </CardContent>
                ) : null}
              </Card>
            </Link>
          ))}
        </section>
      ))}

      {walks.length === 0 ? (
        <p className="pt-12 text-center text-sm text-muted-foreground">Quiet week.</p>
      ) : null}
    </div>
  );
}
