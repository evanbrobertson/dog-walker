import { redirect } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getSession } from '@/lib/auth/session';
import { publicEnv } from '@/lib/env.client';
import { createServerClient } from '@/lib/supabase/server';

export const metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; sent?: string; error?: string }>;
}) {
  const session = await getSession();
  const params = await searchParams;
  if (session.role !== 'anon') {
    redirect(params.next ?? (session.role === 'walker' ? '/admin' : '/app'));
  }

  async function sendMagicLink(formData: FormData) {
    'use server';
    const email = String(formData.get('email') ?? '')
      .trim()
      .toLowerCase();
    const next = String(formData.get('next') ?? '/app');
    if (!email) redirect('/login?error=missing-email');

    const supabase = await createServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        // IMPORTANT: route through an intermediate page we own so email link scanners
        // don't pre-consume the single-use token. See plan §Risk Analysis.
        emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      redirect(`/login?error=${encodeURIComponent(error.message)}`);
    }
    redirect(`/login?sent=1&next=${encodeURIComponent(next)}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-8">
      <header className="space-y-1 text-center">
        <p className="font-display text-3xl tracking-tight">Welcome back</p>
        <p className="text-sm text-muted-foreground">
          We&apos;ll email you a magic link — no password needed.
        </p>
      </header>

      {params.sent ? (
        <div className="rounded-md border border-sage-500/40 bg-sage-50 p-4 text-sm">
          <strong className="font-medium">Check your email.</strong> Click the link we just sent to
          finish signing in.
        </div>
      ) : null}

      {params.error ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {params.error}
        </div>
      ) : null}

      <form action={sendMagicLink} className="space-y-4">
        <input type="hidden" name="next" value={params.next ?? '/app'} />
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
        </div>
        <Button type="submit" className="w-full">
          Send magic link
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground">
        No account yet?{' '}
        <a href="/book" className="underline">
          Book a walk
        </a>{' '}
        to get started.
      </p>
    </main>
  );
}
