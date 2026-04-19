import type { NextRequest } from 'next/server';

import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets and the Next.js internals.
    '/((?!_next/static|_next/image|favicon.ico|icons|manifest.webmanifest|walker.webmanifest|sw.js|sw.js.map|workbox-|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf)$).*)',
  ],
};
