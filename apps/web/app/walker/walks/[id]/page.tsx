import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Walk' };
export const dynamic = 'force-dynamic';

export default async function WalkerWalkDetailPage({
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

  const petRows = await db
    .select({ pet: schema.pets })
    .from(schema.walkPets)
    .innerJoin(schema.pets, eq(schema.pets.id, schema.walkPets.petId))
    .where(eq(schema.walkPets.walkId, id));
  const pets = petRows.map((r) => r.pet);

  async function startWalk() {
    'use server';
    await db
      .update(schema.walks)
      .set({ status: 'in_progress', startedAt: new Date() })
      .where(eq(schema.walks.id, id));
    redirect(`/walker/walks/${id}/active`);
  }

  const canStart = row.walk.status === 'scheduled' || row.walk.status === 'en_route';
  const canResume = row.walk.status === 'in_progress';

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pb-8 pt-10">
      <p className="text-xs text-muted-foreground">
        <Link href="/walker" className="hover:underline">
          ← Today
        </Link>
      </p>

      <Card>
        <CardHeader>
          <Badge variant="secondary" className="w-fit">
            {new Date(row.walk.scheduledAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Badge>
          <CardTitle>{row.household.name}</CardTitle>
          <CardDescription>
            {row.walk.durationMinutes} min · {row.walk.status}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {row.household.address ? (
            <p>
              <span className="font-medium">Address: </span>
              {row.household.address}
            </p>
          ) : null}
          {row.household.accessNotes ? (
            <p className="rounded-md border border-border bg-cream-50 p-3">
              <span className="font-medium">Access: </span>
              {row.household.accessNotes}
            </p>
          ) : null}
          {row.household.vetName ? (
            <p className="text-xs text-muted-foreground">
              Vet: {row.household.vetName}
              {row.household.vetPhone ? ` · ${row.household.vetPhone}` : ''}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <section className="space-y-2">
        <h2 className="font-display text-xl">Pup{pets.length > 1 ? 's' : ''} on this walk</h2>
        <div className="space-y-2">
          {pets.map((pet) => (
            <Link key={pet.id} href={`/walker/pets/${pet.id}`}>
              <Card className="transition-colors hover:bg-muted/50">
                <CardHeader className="flex flex-row items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sage-100 text-xl">
                    🐕
                  </div>
                  <div>
                    <CardTitle className="text-base">{pet.name}</CardTitle>
                    <CardDescription>
                      {pet.breed ?? 'Dog'}
                      {pet.medicalNotes ? ' · ⚕ meds' : ''}
                    </CardDescription>
                  </div>
                </CardHeader>
                {pet.temperamentNotes || pet.medicalNotes ? (
                  <CardContent className="space-y-1 text-xs">
                    {pet.temperamentNotes ? <p>{pet.temperamentNotes}</p> : null}
                    {pet.medicalNotes ? (
                      <p className="text-destructive">⚕ {pet.medicalNotes}</p>
                    ) : null}
                  </CardContent>
                ) : null}
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <div className="sticky bottom-24 flex justify-center">
        {canStart ? (
          <form action={startWalk}>
            <Button type="submit" variant="accent" size="lg" className="w-full px-12">
              Start walk
            </Button>
          </form>
        ) : canResume ? (
          <Button asChild variant="accent" size="lg" className="w-full px-12">
            <Link href={`/walker/walks/${id}/active`}>Resume walk</Link>
          </Button>
        ) : (
          <Badge variant="secondary" className="text-sm">
            Walk {row.walk.status}
          </Badge>
        )}
      </div>
    </div>
  );
}
