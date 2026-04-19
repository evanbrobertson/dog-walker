import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function HomePage() {
  return (
    <>
      {/* --- Hero ------------------------------------------------------- */}
      <section className="container grid gap-10 py-20 md:grid-cols-5 md:py-28">
        <div className="flex flex-col justify-center gap-6 md:col-span-3">
          <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">
            Neighbourhood dog walking
          </span>
          <h1 className="font-display text-5xl leading-[1.05] tracking-tight md:text-7xl">
            Every walk, a <span className="text-accent">little postcard</span> from your pup.
          </h1>
          <p className="max-w-prose text-lg text-muted-foreground">
            Real photos. A map of where we went. A few words about how they did. Not an invoice with
            a receipt — a memory.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" variant="accent">
              <Link href="/book">Book your first walk</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/services">See services</Link>
            </Button>
          </div>
        </div>
        <div className="md:col-span-2">
          <div className="aspect-[4/5] overflow-hidden rounded-2xl border border-border bg-sage-100">
            <div className="flex h-full items-center justify-center text-sage-700">
              <span className="font-display text-4xl">🐕</span>
            </div>
          </div>
        </div>
      </section>

      {/* --- How it works ---------------------------------------------- */}
      <section className="border-y border-border/50 bg-cream-50 py-20">
        <div className="container space-y-10">
          <header className="max-w-prose space-y-2">
            <h2 className="font-display text-3xl tracking-tight md:text-4xl">How it works</h2>
            <p className="text-muted-foreground">
              Three steps to a dog who&apos;s gently tired and happy by dinner.
            </p>
          </header>
          <ol className="grid gap-6 md:grid-cols-3">
            {[
              {
                n: '01',
                title: 'Tell us about your pup',
                body: 'Share their name, quirks, and the little things only you know. Takes 2 minutes.',
              },
              {
                n: '02',
                title: 'Pick your schedule',
                body: 'Standing orders (Tue + Thu at 2pm) or one-offs. Change any time, no fees.',
              },
              {
                n: '03',
                title: 'Receive the report',
                body: "A photo, a route map, a note. Delivered to your phone the moment we're done.",
              },
            ].map((step) => (
              <li key={step.n} className="rounded-2xl border border-border bg-card p-6">
                <div className="font-display text-2xl text-accent">{step.n}</div>
                <h3 className="mt-2 font-display text-xl">{step.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* --- Services teaser ------------------------------------------- */}
      <section className="container py-20">
        <header className="max-w-prose space-y-2">
          <h2 className="font-display text-3xl tracking-tight md:text-4xl">Services</h2>
          <p className="text-muted-foreground">Simple, transparent pricing. No package lock-ins.</p>
        </header>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { name: '30-minute walk', price: '$25', body: 'A brisk half-hour around the block.' },
            {
              name: '60-minute walk',
              price: '$45',
              body: 'A long adventure — great for energetic dogs.',
            },
            { name: 'Puppy visit', price: '$20', body: 'Short visit for puppies and seniors.' },
          ].map((service) => (
            <Card key={service.name}>
              <CardHeader>
                <CardDescription>{service.price}</CardDescription>
                <CardTitle>{service.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{service.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}
