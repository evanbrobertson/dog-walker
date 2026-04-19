'use client';

/**
 * Client-only Leaflet map displaying a decoded polyline.
 *
 * Dynamic-imported from the Report Card with ssr:false — Leaflet touches `window`
 * during module init and cannot be server-rendered.
 *
 * Tile source: MapTiler if NEXT_PUBLIC_MAPTILER_KEY is set, otherwise falls back to
 * tile.openstreetmap.org for DEV ONLY (policy violation at any real scale — see plan
 * §Risk Analysis #12). Swap to a self-hosted or paid tile source before launch.
 */
import polyline from '@mapbox/polyline';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

import { publicEnv } from '@/lib/env.client';

export interface RouteMapProps {
  encodedPolyline: string;
}

export function RouteMap({ encodedPolyline }: RouteMapProps) {
  const nodeRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!nodeRef.current) return;

    const coords = polyline.decode(encodedPolyline, 6) as [number, number][];
    if (coords.length === 0) return;

    if (!mapRef.current) {
      mapRef.current = L.map(nodeRef.current, { preferCanvas: true, zoomControl: false });

      const tileUrl = publicEnv.NEXT_PUBLIC_MAPTILER_KEY
        ? `https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${publicEnv.NEXT_PUBLIC_MAPTILER_KEY}`
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

      L.tileLayer(tileUrl, {
        maxZoom: 19,
        attribution: publicEnv.NEXT_PUBLIC_MAPTILER_KEY
          ? '© MapTiler © OpenStreetMap contributors'
          : '© OpenStreetMap contributors',
      }).addTo(mapRef.current);
    }

    const polyLayer = L.polyline(coords, {
      color: 'hsl(18 55% 55%)', // terracotta accent
      weight: 4,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(mapRef.current);

    mapRef.current.fitBounds(polyLayer.getBounds(), { padding: [24, 24] });

    return () => {
      polyLayer.remove();
    };
  }, [encodedPolyline]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  return <div ref={nodeRef} className="aspect-[4/3] w-full rounded-xl border border-border" />;
}
