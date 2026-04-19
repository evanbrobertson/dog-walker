import { revalidatePath } from 'next/cache';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { db, schema } from '@/lib/db/client';
import { formatCents } from '@/lib/utils';
import { asc } from 'drizzle-orm';

export const metadata = { title: 'Services' };
export const dynamic = 'force-dynamic';

async function createService(formData: FormData) {
  'use server';
  const name = String(formData.get('name') ?? '').trim();
  const durationMinutes = Number(formData.get('duration_minutes') ?? 0);
  const defaultPriceCents = Math.round(Number(formData.get('price_dollars') ?? 0) * 100);
  if (!name || durationMinutes <= 0 || defaultPriceCents < 0) return;

  await db.insert(schema.serviceTypes).values({
    name,
    durationMinutes,
    defaultPriceCents,
    description: String(formData.get('description') ?? '').trim() || null,
  });
  revalidatePath('/admin/services');
}

export default async function ServicesAdminPage() {
  const services = await db
    .select()
    .from(schema.serviceTypes)
    .orderBy(asc(schema.serviceTypes.durationMinutes));

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Services</h1>
        <p className="text-muted-foreground">
          The walk menu shown on the marketing site and booking form. Sync each one to Cal.diy as an
          event type after creating.
        </p>
      </header>

      <div className="grid gap-3">
        {services.map((s) => (
          <Card key={s.id}>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle>{s.name}</CardTitle>
                <CardDescription>
                  {s.durationMinutes} min · {formatCents(s.defaultPriceCents)}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {s.calEventTypeId ? (
                  <Badge variant="success">Cal-synced</Badge>
                ) : (
                  <Badge variant="secondary">Not synced</Badge>
                )}
                {s.active ? (
                  <Badge variant="outline">Active</Badge>
                ) : (
                  <Badge variant="secondary">Disabled</Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {s.description ?? '—'}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add a service</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createService} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" name="name" required placeholder="45-minute walk" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="duration_minutes">Duration (min)</Label>
              <Input id="duration_minutes" name="duration_minutes" type="number" min={1} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="price_dollars">Price ($)</Label>
              <Input
                id="price_dollars"
                name="price_dollars"
                type="number"
                min={0}
                step="0.01"
                required
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" name="description" />
            </div>
            <div className="md:col-span-2">
              <Button type="submit">Add service</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
