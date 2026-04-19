/**
 * Server-side Nominatim proxy. Keeps the browser off the public endpoint
 * (rate-limit abuse + policy violation) and lets us centralize caching +
 * User-Agent compliance.
 */
import { type NextRequest, NextResponse } from 'next/server';

import { geocodeSearch } from '@/lib/nominatim/client';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q');
  if (!q) return NextResponse.json({ results: [] });
  try {
    const results = await geocodeSearch(q);
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'geocode failed' },
      { status: 502 },
    );
  }
}
