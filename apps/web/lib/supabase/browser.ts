/**
 * Browser Supabase client. Use from Client Components.
 * Shares session state with the server via cookies.
 */
import { createBrowserClient } from '@supabase/ssr';

import { publicEnv } from '@/lib/env.client';

let _client: ReturnType<typeof createBrowserClient> | undefined;

export function supabaseBrowser() {
  if (_client) return _client;
  _client = createBrowserClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return _client;
}
