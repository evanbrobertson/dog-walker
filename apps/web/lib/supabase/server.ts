/**
 * Server-side Supabase client. Use from Server Components, Route Handlers, and Server Actions.
 * Respects the authenticated user's session via cookies (set by @supabase/ssr).
 *
 *   const supabase = await createServerClient();
 *   const { data, error } = await supabase.from('walks').select('*');
 */
import 'server-only';
import { createServerClient as createSsrClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { env } from '@/lib/env';
import { publicEnv } from '@/lib/env.client';

export async function createServerClient() {
  const cookieStore = await cookies();
  return createSsrClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // `cookies()` is read-only when called outside a Server Action/Route Handler.
            // That's fine — middleware will refresh the session on the next request.
          }
        },
      },
    },
  );
}

/**
 * Service-role client. BYPASSES RLS. Use only from server-side jobs that need
 * trusted access (cron, webhooks, outbox worker). Never expose to the browser.
 */
export function createServiceRoleClient() {
  return createSsrClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    cookies: { getAll: () => [], setAll: () => {} },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
