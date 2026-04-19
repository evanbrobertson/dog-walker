import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Pet' };
export const dynamic = 'force-dynamic';

export default async function WalkerPetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [row] = await db
    .select({ pet: schema.pets, household: schema.households })
    .from(schema.pets)
    .innerJoin(schema.households, eq(schema.pets.householdId, schema.households.id))
    .where(eq(schema.pets.id, id));
  if (!row) notFound();

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pb-8 pt-10">
      <p className="text-xs text-muted-foreground">
        <Link href="/walker/pets" className="hover:underline">
          ← Pets
        </Link>
      </p>
      <header className="flex items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-sage-100 text-4xl">
          🐕
        </div>
        <div>
          <h1 className="font-display text-3xl tracking-tight">{row.pet.name}</h1>
          <p className="text-sm text-muted-foreground">
            {row.pet.breed ?? 'Dog'}
            {row.pet.weightLbs ? ` · ${row.pet.weightLbs} lb` : ''}
          </p>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardDescription>Household</CardDescription>
          <CardTitle className="text-lg">{row.household.name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {row.household.address ? <p>📍 {row.household.address}</p> : null}
          {row.household.accessNotes ? (
            <p className="rounded-md bg-cream-50 p-2">🔑 {row.household.accessNotes}</p>
          ) : null}
        </CardContent>
      </Card>

      {row.pet.temperamentNotes ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Temperament</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{row.pet.temperamentNotes}</CardContent>
        </Card>
      ) : null}

      {row.pet.medicalNotes ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-base text-destructive">⚕ Medical</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{row.pet.medicalNotes}</CardContent>
        </Card>
      ) : null}

      {row.pet.walkPreferences ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Walk preferences</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{row.pet.walkPreferences}</CardContent>
        </Card>
      ) : null}
    </div>
  );
}
