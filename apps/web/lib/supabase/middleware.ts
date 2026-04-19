/**
 * Session-refreshing middleware. Runs on every request (see /middleware.ts matcher) and
 * transparently rotates the Supabase auth cookie. Also resolves the user's role claim
 * and enforces route-level access (owner vs walker).
 */
import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';

import { publicEnv } from '@/lib/env.client';

type Role = 'owner' | 'walker' | 'anon';

export async function updateSession(request: NextRequest) {
  const response = NextResponse.next({ request });

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const role: Role = resolveRole(user);

  // Route-level guards. Lightly opinionated: if you're not the right role, bounce you.
  const path = request.nextUrl.pathname;

  if (path.startsWith('/admin') && role !== 'walker') {
    return NextResponse.redirect(new URL(`/login?next=${path}`, request.url));
  }
  if (path.startsWith('/walker') && role !== 'walker') {
    return NextResponse.redirect(new URL(`/login?next=${path}`, request.url));
  }
  if (path.startsWith('/app') && role === 'anon') {
    return NextResponse.redirect(new URL(`/login?next=${path}`, request.url));
  }

  return response;
}

function resolveRole(user: { app_metadata?: Record<string, unknown> } | null): Role {
  if (!user) return 'anon';
  const meta = user.app_metadata ?? {};
  const claimRole = meta.user_role;
  if (claimRole === 'walker') return 'walker';
  return 'owner';
}
