import Link from 'next/link';

import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-6xl">🐾</p>
      <h1 className="font-display text-3xl tracking-tight">We couldn&apos;t find that.</h1>
      <p className="text-muted-foreground">The page may have moved, or the link might be stale.</p>
      <Button asChild variant="outline">
        <Link href="/">Back to the home page</Link>
      </Button>
    </main>
  );
}
