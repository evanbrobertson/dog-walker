'use client';

/**
 * Client-only loader for the Leaflet-based RouteMap.
 *
 * Next.js 15 disallows `dynamic(..., { ssr: false })` inside Server Components, so this
 * tiny client wrapper owns the dynamic import. Server Components treat the import as a
 * normal Client Component reference; the bundler only loads the Leaflet chunk on the
 * client (where `window` is defined).
 */
import dynamic from 'next/dynamic';

const RouteMap = dynamic(() => import('./route-map').then((m) => m.RouteMap), {
  ssr: false,
  loading: () => (
    <div
      className="aspect-[4/3] w-full animate-pulse rounded-xl bg-muted"
      aria-label="Loading map"
    />
  ),
});

export function RouteMapLoader({ encodedPolyline }: { encodedPolyline: string }) {
  return <RouteMap encodedPolyline={encodedPolyline} />;
}
