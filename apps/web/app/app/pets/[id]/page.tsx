import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { requireOwner } from '@/lib/auth/session';
import { db, schema } from '@/lib/db/client';
import { and, eq } from 'drizzle-orm';

export const metadata = { title: 'Your pup' };
export const dynamic = 'force-dynamic';

export default async function OwnerPetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireOwner();
  if (!session.householdId) redirect('/login');

  const [petRow] = await db
    .select()
    .from(schema.pets)
    .where(and(eq(schema.pets.id, id), eq(schema.pets.householdId, session.householdId)));
  if (!petRow) notFound();
  const pet = petRow;

  async function updatePet(formData: FormData) {
    'use server';
    const session = await requireOwner();
    if (!session.householdId) redirect('/login');
    await db
      .update(schema.pets)
      .set({
        name: String(formData.get('name') ?? '').trim() || pet.name,
        temperamentNotes: String(formData.get('temperament_notes') ?? '').trim() || null,
        medicalNotes: String(formData.get('medical_notes') ?? '').trim() || null,
        walkPreferences: String(formData.get('walk_preferences') ?? '').trim() || null,
      })
      .where(and(eq(schema.pets.id, id), eq(schema.pets.householdId, session.householdId)));
    revalidatePath(`/app/pets/${id}`);
  }

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 pb-8 pt-10">
      <p className="text-xs text-muted-foreground">
        <Link href="/app" className="hover:underline">
          ← Home
        </Link>
      </p>

      <Card>
        <CardHeader className="flex flex-row items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sage-100 text-3xl">
            🐕
          </div>
          <div>
            <CardTitle>{pet.name}</CardTitle>
            <CardDescription>
              {pet.breed ?? 'Dog'}
              {pet.weightLbs ? ` · ${pet.weightLbs} lb` : ''}
            </CardDescription>
          </div>
        </CardHeader>
      </Card>

      <form action={updatePet} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" defaultValue={pet.name} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="temperament_notes">What should we know?</Label>
          <Textarea
            id="temperament_notes"
            name="temperament_notes"
            defaultValue={pet.temperamentNotes ?? ''}
            placeholder="Friendly, skittish around men in hats…"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="medical_notes">Medical notes</Label>
          <Textarea
            id="medical_notes"
            name="medical_notes"
            defaultValue={pet.medicalNotes ?? ''}
            placeholder="Meds at 2pm, one tablet w/ food"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="walk_preferences">Walk preferences</Label>
          <Textarea
            id="walk_preferences"
            name="walk_preferences"
            defaultValue={pet.walkPreferences ?? ''}
            placeholder="Loves the park, hates other dogs"
          />
        </div>

        <Button type="submit" className="w-full">
          Save
        </Button>
      </form>
    </div>
  );
}
