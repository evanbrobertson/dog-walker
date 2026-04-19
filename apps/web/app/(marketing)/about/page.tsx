export const metadata = { title: 'About' };

export default function AboutPage() {
  return (
    <article className="container prose prose-stone mx-auto max-w-prose py-16 md:py-24">
      <h1 className="font-display text-4xl tracking-tight md:text-5xl">About</h1>
      <p className="text-lg text-muted-foreground">
        A solo, neighbourhood dog-walking business built on the belief that the owner&apos;s
        experience should be the product — not a bolted-on portal.
      </p>
      <p>
        Every walk is one household at a time. Never a pack, never rushed. You get a photo, a map of
        where we went, and a short note when we&apos;re done.
      </p>
      <p>
        Invoices go out weekly in arrears — no subscription lock-in, no deposits, no fees for
        skipping a week.
      </p>
    </article>
  );
}
