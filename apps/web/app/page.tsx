import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-8 text-center">
      <p className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">
        Phase 0 · Hello world
      </p>
      <h1 className="font-display text-5xl tracking-tight md:text-6xl">Thoughtful dog walking.</h1>
      <p className="max-w-prose text-balance text-muted-foreground">
        The marketing site, booking flow, and PWA land here next. For now, this page confirms the
        Next.js app is wired to Tailwind, Fraunces, and Inter.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/admin"
          className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:opacity-90"
        >
          Admin
        </Link>
        <Link
          href="/book"
          className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted"
        >
          Book a walk
        </Link>
      </div>
    </main>
  );
}
