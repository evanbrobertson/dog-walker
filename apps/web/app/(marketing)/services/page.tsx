import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';
import { formatCents } from '@/lib/utils';
import { desc, eq } from 'drizzle-orm';

export const metadata = { title: 'Services' };

export const revalidate = 300; // Re-render every 5 min so admin edits surface quickly.

export default async function ServicesPage() {
  const services = await db
    .select()
    .from(schema.serviceTypes)
    .where(eq(schema.serviceTypes.active, true))
    .orderBy(desc(schema.serviceTypes.durationMinutes));

  return (
    <section className="container py-16 md:py-24">
      <header className="mx-auto max-w-2xl space-y-4 text-center">
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">Services &amp; pricing</h1>
        <p className="text-muted-foreground">
          Every walk is a private, one-household walk — never a pack. Pick what suits your dog.
        </p>
      </header>

      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {services.map((service) => (
          <Card key={service.id}>
            <CardHeader>
              <CardDescription>{formatCents(service.defaultPriceCents)}</CardDescription>
              <CardTitle>{service.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {service.description ?? `${service.durationMinutes} minutes of focused walking.`}
              </p>
              <Button asChild variant="outline" className="w-full">
                <Link href={`/book?service=${service.id}`}>Book this</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {services.length === 0 ? (
        <p className="mt-12 text-center text-sm text-muted-foreground">
          Service menu loading — ask us directly at{' '}
          <a className="underline" href="mailto:hello@example.com">
            hello@example.com
          </a>
          .
        </p>
      ) : null}
    </section>
  );
}
