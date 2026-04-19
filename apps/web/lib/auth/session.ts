/**
 * Helpers for resolving the current user + role + household from the server session.
 * Call these from Server Components or Server Actions — they read cookies.
 */
import 'server-only';
import { redirect } from 'next/navigation';

import { createServerClient } from '@/lib/supabase/server';

export type Role = 'owner' | 'walker' | 'anon';

export interface Session {
  userId: string | null;
  email: string | null;
  role: Role;
  householdId: string | null;
}

export async function getSession(): Promise<Session> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { userId: null, email: null, role: 'anon', householdId: null };

  const meta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const role = (meta.user_role === 'walker' ? 'walker' : 'owner') as Role;
  const householdId = typeof meta.household_id === 'string' ? meta.household_id : null;

  return { userId: user.id, email: user.email ?? null, role, householdId };
}

export async function requireWalker(): Promise<Session> {
  const session = await getSession();
  if (session.role !== 'walker') redirect('/login?next=/admin');
  return session;
}

export async function requireOwner(): Promise<Session> {
  const session = await getSession();
  if (session.role === 'anon') redirect('/login?next=/app');
  return session;
}
