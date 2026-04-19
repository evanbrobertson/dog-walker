import { asc, eq } from 'drizzle-orm';
import Link from 'next/link';

import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Pets' };
export const dynamic = 'force-dynamic';

export default async function WalkerPetsPage() {
  const pets = await db
    .select({ pet: schema.pets, household: schema.households })
    .from(schema.pets)
    .innerJoin(schema.households, eq(schema.pets.householdId, schema.households.id))
    .where(eq(schema.pets.active, true))
    .orderBy(asc(schema.pets.name));

  return (
    <div className="mx-auto max-w-md space-y-3 px-4 pb-8 pt-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Pets</h1>
        <p className="text-sm text-muted-foreground">Reference card before any walk.</p>
      </header>
      {pets.map(({ pet, household }) => (
        <Link key={pet.id} href={`/walker/pets/${pet.id}`}>
          <Card className="transition-colors hover:bg-muted/50">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sage-100 text-xl">
                🐕
              </div>
              <div>
                <CardTitle className="text-lg">{pet.name}</CardTitle>
                <CardDescription>
                  {household.name} · {pet.breed ?? 'Dog'}
                </CardDescription>
              </div>
            </CardHeader>
          </Card>
        </Link>
      ))}
    </div>
  );
}
