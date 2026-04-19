import Link from 'next/link';

import { Button } from '@/components/ui/button';

export const metadata = { title: 'Request received' };

export default function ConfirmedPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-8 text-center">
      <p className="text-5xl">🐾</p>
      <h1 className="font-display text-3xl tracking-tight">We got it.</h1>
      <p className="text-muted-foreground">
        Check your email — we&apos;ll send confirmation details and a link to set up your PWA within
        the next day. Can&apos;t wait to meet your pup.
      </p>
      <Button asChild variant="outline">
        <Link href="/">Back home</Link>
      </Button>
    </main>
  );
}
