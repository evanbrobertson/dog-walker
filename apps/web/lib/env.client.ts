/**
 * Client-safe env shim. Next.js inlines NEXT_PUBLIC_* at build time; we re-export them
 * through a single typed object so components don't sprinkle `process.env.NEXT_PUBLIC_*`
 * strings everywhere.
 */
import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),
  NEXT_PUBLIC_MAPTILER_KEY: z.string().optional(),
});

const raw = {
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  NEXT_PUBLIC_MAPTILER_KEY: process.env.NEXT_PUBLIC_MAPTILER_KEY,
};

const parsed = schema.safeParse(raw);
if (!parsed.success) {
  // Don't throw at module load time on the client — UI will handle missing env gracefully.
  console.warn('⚠️  Missing NEXT_PUBLIC_* vars:', parsed.error.flatten().fieldErrors);
}

export const publicEnv = parsed.success
  ? parsed.data
  : ({
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SUPABASE_URL: raw.NEXT_PUBLIC_SUPABASE_URL ?? '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: raw.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: raw.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      NEXT_PUBLIC_MAPTILER_KEY: raw.NEXT_PUBLIC_MAPTILER_KEY,
    } satisfies z.infer<typeof schema>);
