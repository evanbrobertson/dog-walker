import { redirect } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'New household' };

async function createHousehold(formData: FormData) {
  'use server';
  const name = String(formData.get('name') ?? '').trim();
  if (!name) return;

  const rows = await db
    .insert(schema.households)
    .values({
      name,
      address: String(formData.get('address') ?? '').trim() || null,
      accessNotes: String(formData.get('access_notes') ?? '').trim() || null,
      vetName: String(formData.get('vet_name') ?? '').trim() || null,
      vetPhone: String(formData.get('vet_phone') ?? '').trim() || null,
    })
    .returning({ id: schema.households.id });

  const row = rows[0];
  if (!row) throw new Error('Failed to create household');
  redirect(`/admin/households/${row.id}`);
}

export default function NewHouseholdPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-3xl tracking-tight">New household</h1>
        <p className="text-muted-foreground">Add the humans &amp; pets on the next screen.</p>
      </header>

      <form action={createHousehold} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="name">Household name</Label>
          <Input id="name" name="name" required placeholder="The Henderson Family" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="address">Address</Label>
          <Input id="address" name="address" placeholder="123 Maple St, Toronto" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="access_notes">Access notes</Label>
          <Textarea
            id="access_notes"
            name="access_notes"
            placeholder="Lockbox by back door, code 4412"
          />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="vet_name">Vet name</Label>
            <Input id="vet_name" name="vet_name" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vet_phone">Vet phone</Label>
            <Input id="vet_phone" name="vet_phone" />
          </div>
        </div>
        <div className="flex gap-3">
          <Button type="submit">Create household</Button>
          <Button asChild variant="ghost">
            <a href="/admin/households">Cancel</a>
          </Button>
        </div>
      </form>
    </div>
  );
}
