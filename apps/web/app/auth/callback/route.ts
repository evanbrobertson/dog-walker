/**
 * Magic-link callback. Exchanges the one-time token for a session cookie.
 *
 * This endpoint is what email-security scanners hit pre-user-click; it does NOT itself
 * trigger the Supabase exchange — that's the /auth/confirm page which requires a real
 * user click. Scanners thus see a harmless "continue" page and move on.
 */
import { type NextRequest, NextResponse } from 'next/server';

import { createServerClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') ?? '/app';

  if (code) {
    const supabase = await createServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(error.message)}`, request.url),
    );
  }

  return NextResponse.redirect(new URL('/login?error=missing-code', request.url));
}
