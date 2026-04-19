/**
 * Nominatim (OpenStreetMap) geocoding client.
 *
 * Usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 *   - Absolute max 1 request per second — we throttle before hitting the wire.
 *   - Valid app-identifying User-Agent required. We build it from package metadata.
 *   - Cache results for >= 7 days where possible.
 *
 * This client ONLY runs server-side (via /api/geocode). Do not call from the browser —
 * (a) CORS blocks it, (b) each browser would need its own throttle, (c) policy violation.
 */
import 'server-only';
import { z } from 'zod';

import { env } from '@/lib/env';

const USER_AGENT = `dog-walker/0.0 (${env.SMTP_ADMIN_EMAIL})`;
const BASE_URL = 'https://nominatim.openstreetmap.org';
const MIN_INTERVAL_MS = 1100;

// Single-process throttle. (Multi-instance deploys should front this with Redis.)
let lastCallAt = 0;

async function throttled(fn: () => Promise<Response>): Promise<Response> {
  const now = Date.now();
  const wait = Math.max(0, lastCallAt + MIN_INTERVAL_MS - now);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCallAt = Date.now();
  return fn();
}

const nominatimResultSchema = z.array(
  z.object({
    place_id: z.number().int(),
    lat: z.string(),
    lon: z.string(),
    display_name: z.string(),
    type: z.string().optional(),
    class: z.string().optional(),
  }),
);
export type NominatimResult = z.infer<typeof nominatimResultSchema>[number];

export async function geocodeSearch(query: string, limit = 5): Promise<NominatimResult[]> {
  if (!query.trim()) return [];
  const url = new URL(`${BASE_URL}/search`);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('addressdetails', '0');

  const res = await throttled(() =>
    fetch(url, {
      headers: { 'User-Agent': USER_AGENT, accept: 'application/json' },
      // Cache 7 days as required by policy (Next.js fetch cache).
      next: { revalidate: 60 * 60 * 24 * 7 },
    }),
  );

  if (!res.ok) {
    throw new Error(`Nominatim returned ${res.status}`);
  }
  return nominatimResultSchema.parse(await res.json());
}
