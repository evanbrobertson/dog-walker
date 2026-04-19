import Link from 'next/link';

import { PushSubscribeButton } from '@/components/push/subscribe-button';
import { PwaInstallPrompt } from '@/components/pwa/install-prompt';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireOwner } from '@/lib/auth/session';
import { db, schema } from '@/lib/db/client';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';

export const metadata = { title: 'Home' };
export const dynamic = 'force-dynamic';

export default async function OwnerHome() {
  const session = await requireOwner();
  if (!session.householdId) {
    return (
      <section className="mx-auto max-w-md p-6 text-center">
        <p className="text-muted-foreground">
          Your account isn&apos;t linked to a household yet. Get in touch so we can sort it out.
        </p>
      </section>
    );
  }

  const [pets, upcoming, latestReport] = await Promise.all([
    db
      .select()
      .from(schema.pets)
      .where(and(eq(schema.pets.householdId, session.householdId), eq(schema.pets.active, true))),
    db
      .select()
      .from(schema.walks)
      .where(
        and(
          eq(schema.walks.householdId, session.householdId),
          gt(schema.walks.scheduledAt, new Date()),
          eq(schema.walks.status, 'scheduled'),
        ),
      )
      .orderBy(schema.walks.scheduledAt)
      .limit(1),
    db
      .select({ walk: schema.walks, report: schema.visitReports })
      .from(schema.visitReports)
      .innerJoin(schema.walks, eq(schema.walks.id, schema.visitReports.walkId))
      .where(
        and(
          eq(schema.walks.householdId, session.householdId),
          isNull(schema.visitReports.readByOwnerAt),
        ),
      )
      .orderBy(desc(schema.visitReports.submittedAt))
      .limit(1),
  ]);

  const next = upcoming[0];
  const unreadReport = latestReport[0];

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pb-8 pt-10">
      <header className="space-y-1">
        <p className="text-xs text-muted-foreground">Hi {session.email ?? 'there'}</p>
        <h1 className="font-display text-3xl tracking-tight">Your pup&apos;s day</h1>
      </header>

      <PwaInstallPrompt />

      {/* Latest unread report — the emotional core */}
      {unreadReport ? (
        <Link href={`/app/walks/${unreadReport.walk.id}`} className="block">
          <Card className="border-accent/30 bg-accent/5 transition-colors hover:bg-accent/10">
            <CardHeader>
              <Badge variant="accent" className="w-fit">
                New report
              </Badge>
              <CardTitle>
                {new Date(unreadReport.report.submittedAt).toLocaleDateString()}
              </CardTitle>
              <CardDescription>
                {(unreadReport.report.photoUrls ?? []).length > 0
                  ? `${unreadReport.report.photoUrls.length} photo(s) · tap to see the walk`
                  : 'Tap to see the walk'}
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
      ) : null}

      {/* Next walk */}
      <Card>
        <CardHeader>
          <CardDescription>Next walk</CardDescription>
          {next ? (
            <>
              <CardTitle>
                {new Date(next.scheduledAt).toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                })}
              </CardTitle>
              <CardDescription>
                {new Date(next.scheduledAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · {next.durationMinutes} min
              </CardDescription>
            </>
          ) : (
            <CardTitle className="text-muted-foreground">Nothing scheduled</CardTitle>
          )}
        </CardHeader>
        <CardContent className="flex gap-2">
          <Link
            href="/app/schedule"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Schedule →
          </Link>
        </CardContent>
      </Card>

      {/* Pets */}
      <section className="space-y-2">
        <h2 className="font-display text-xl">Your pup{pets.length > 1 ? 's' : ''}</h2>
        <div className="grid gap-3">
          {pets.map((pet) => (
            <Link key={pet.id} href={`/app/pets/${pet.id}`}>
              <Card className="transition-colors hover:bg-muted/50">
                <CardHeader className="flex flex-row items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sage-100 text-2xl">
                    🐕
                  </div>
                  <div>
                    <CardTitle className="text-lg">{pet.name}</CardTitle>
                    <CardDescription>{pet.breed ?? 'Dog'}</CardDescription>
                  </div>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <PushSubscribeButton />
    </div>
  );
}
