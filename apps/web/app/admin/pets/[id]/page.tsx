import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { db, schema } from '@/lib/db/client';
import { eq } from 'drizzle-orm';

export const metadata = { title: 'Pet' };
export const dynamic = 'force-dynamic';

export default async function PetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [pet] = await db.select().from(schema.pets).where(eq(schema.pets.id, id));
  if (!pet) notFound();

  async function updatePet(formData: FormData) {
    'use server';
    await db
      .update(schema.pets)
      .set({
        name: String(formData.get('name') ?? '').trim(),
        breed: String(formData.get('breed') ?? '').trim() || null,
        temperamentNotes: String(formData.get('temperament_notes') ?? '').trim() || null,
        medicalNotes: String(formData.get('medical_notes') ?? '').trim() || null,
        walkPreferences: String(formData.get('walk_preferences') ?? '').trim() || null,
        active: formData.get('active') === 'on',
      })
      .where(eq(schema.pets.id, id));
    revalidatePath(`/admin/pets/${id}`);
  }

  return (
    <div className="max-w-2xl space-y-6">
      <header className="space-y-2">
        <p className="text-xs text-muted-foreground">
          <Link href={`/admin/households/${pet.householdId}`} className="hover:underline">
            ← Back to household
          </Link>
        </p>
        <h1 className="font-display text-3xl tracking-tight">{pet.name}</h1>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={updatePet} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" defaultValue={pet.name} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="breed">Breed</Label>
                <Input id="breed" name="breed" defaultValue={pet.breed ?? ''} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="temperament_notes">Temperament</Label>
              <Textarea
                id="temperament_notes"
                name="temperament_notes"
                defaultValue={pet.temperamentNotes ?? ''}
                placeholder="Skittish around strangers, loves squirrels…"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="medical_notes">Medical notes</Label>
              <Textarea
                id="medical_notes"
                name="medical_notes"
                defaultValue={pet.medicalNotes ?? ''}
                placeholder="Meds at 2pm, 1 tablet w/ food"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="walk_preferences">Walk preferences</Label>
              <Textarea
                id="walk_preferences"
                name="walk_preferences"
                defaultValue={pet.walkPreferences ?? ''}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="active"
                defaultChecked={pet.active}
                className="h-4 w-4 rounded border-border"
              />
              Active
            </label>
            <Button type="submit">Save</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
