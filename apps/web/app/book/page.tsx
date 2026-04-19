import { eq } from 'drizzle-orm';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { db, schema } from '@/lib/db/client';
import { formatCents } from '@/lib/utils';

import { submitBooking } from './actions';

export const metadata = { title: 'Book a walk' };

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; error?: string }>;
}) {
  const params = await searchParams;
  const services = await db
    .select()
    .from(schema.serviceTypes)
    .where(eq(schema.serviceTypes.active, true));

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <header className="space-y-2 text-center">
        <p className="w-fit mx-auto rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">
          Booking
        </p>
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">
          Tell us about your pup.
        </h1>
        <p className="text-muted-foreground">
          Takes about 2 minutes. You&apos;ll hear back within a day with next steps.
        </p>
      </header>

      {params.error ? (
        <div className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {params.error}
        </div>
      ) : null}

      <form action={submitBooking} className="mt-10 space-y-6">
        {/* --- Pet ------------------------------------------------------ */}
        <Card>
          <CardHeader>
            <CardTitle>Your dog</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="pet_name">Name</Label>
              <Input id="pet_name" name="pet_name" required placeholder="Biscuit" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pet_breed">Breed</Label>
              <Input id="pet_breed" name="pet_breed" placeholder="Golden Retriever" />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="pet_temperament">What should we know about their personality?</Label>
              <Textarea
                id="pet_temperament"
                name="pet_temperament"
                placeholder="Friendly, loves squirrels. Shy around men in hats."
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="pet_medical">Any medical notes?</Label>
              <Textarea
                id="pet_medical"
                name="pet_medical"
                placeholder="Meds at 2pm, one tablet with food"
              />
            </div>
          </CardContent>
        </Card>

        {/* --- Location ------------------------------------------------- */}
        <Card>
          <CardHeader>
            <CardTitle>Where are you?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input id="address" name="address" required placeholder="123 Maple St, Toronto" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="access_notes">How do we get in?</Label>
              <Textarea
                id="access_notes"
                name="access_notes"
                placeholder="Lockbox on back door, code 4412. Leash hanging by the kitchen."
              />
            </div>
          </CardContent>
        </Card>

        {/* --- Schedule ------------------------------------------------- */}
        <Card>
          <CardHeader>
            <CardTitle>When would you like walks?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="service_type_id">Service</Label>
              <select
                id="service_type_id"
                name="service_type_id"
                defaultValue={params.service ?? services[0]?.id ?? ''}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                required
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {formatCents(s.defaultPriceCents)}
                  </option>
                ))}
              </select>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Cadence</legend>
              <label className="flex gap-3 rounded-md border border-border p-3 cursor-pointer has-[:checked]:border-accent">
                <input type="radio" name="cadence" value="weekly" defaultChecked />
                <div>
                  <p className="font-medium">Standing order</p>
                  <p className="text-xs text-muted-foreground">
                    Same days each week. Pause or skip any time.
                  </p>
                </div>
              </label>
              <label className="flex gap-3 rounded-md border border-border p-3 cursor-pointer has-[:checked]:border-accent">
                <input type="radio" name="cadence" value="one_off" />
                <div>
                  <p className="font-medium">One-time walk</p>
                  <p className="text-xs text-muted-foreground">Pick a single date &amp; time.</p>
                </div>
              </label>
            </fieldset>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="preferred_days">
                  Days <span className="text-xs text-muted-foreground">(standing only)</span>
                </Label>
                <Input id="preferred_days" name="preferred_days" placeholder="mon, wed, fri" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="preferred_time">Time</Label>
                <Input id="preferred_time" name="preferred_time" type="time" defaultValue="11:00" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="one_off_datetime">
                One-off date/time{' '}
                <span className="text-xs text-muted-foreground">(one-off only)</span>
              </Label>
              <Input id="one_off_datetime" name="one_off_datetime" type="datetime-local" />
            </div>
          </CardContent>
        </Card>

        {/* --- You ------------------------------------------------------ */}
        <Card>
          <CardHeader>
            <CardTitle>About you</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="owner_name">Your name</Label>
              <Input id="owner_name" name="owner_name" required placeholder="Jane Henderson" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="owner_email">Email</Label>
              <Input id="owner_email" name="owner_email" type="email" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="owner_phone">Phone</Label>
              <Input id="owner_phone" name="owner_phone" type="tel" />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="notes">Anything else we should know?</Label>
              <Textarea id="notes" name="notes" />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button asChild variant="ghost">
            <a href="/">Cancel</a>
          </Button>
          <Button type="submit" variant="accent" size="lg">
            Request first walk
          </Button>
        </div>
      </form>
    </div>
  );
}
