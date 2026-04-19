/**
 * Client-side GPS recorder.
 *
 * Design per the plan's research:
 *   - `watchPosition({ enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 })`
 *   - Keep one sample per 5–10 seconds OR 10 m of movement (whichever first)
 *   - Drop samples with `accuracy > 50 m` or implausible speed (> 60 km/h for a walk)
 *   - Persist each kept sample to Dexie so a crash/reload doesn't lose the track
 *   - iOS stops `watchPosition` on screen lock — request a Screen Wake Lock on start
 *     and release on end (Safari 18.4+). Pre-18.4 devices keep screen on manually.
 *   - On stop: run Douglas–Peucker (`simplify-js`) then encode via
 *     `@mapbox/polyline` precision 6.
 */
import polyline from '@mapbox/polyline';
import simplify from 'simplify-js';

import { type WalkPointRow, walkerDb } from '@/lib/offline/queue';

interface Sample {
  lat: number;
  lng: number;
  accuracy: number;
  speed: number | null;
  timestamp: number;
}

export interface GpsRecorderCallbacks {
  onSample?: (s: Sample) => void;
  onError?: (err: GeolocationPositionError) => void;
}

export class GpsRecorder {
  private watchId: number | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private lastKept: Sample | null = null;
  private readonly MIN_INTERVAL_MS = 5_000;
  private readonly MIN_DISTANCE_M = 10;
  private readonly MAX_ACCURACY_M = 50;
  private readonly MAX_SPEED_MPS = 60_000 / 3600;

  constructor(
    private readonly walkId: string,
    private readonly cbs: GpsRecorderCallbacks = {},
  ) {}

  async start(): Promise<void> {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) return;

    try {
      if ('wakeLock' in navigator) {
        this.wakeLock = await (
          navigator as Navigator & {
            wakeLock: { request: (kind: 'screen') => Promise<WakeLockSentinel> };
          }
        ).wakeLock.request('screen');
      }
    } catch {
      // Wake Lock not supported or denied — user must keep screen on manually.
    }

    this.watchId = navigator.geolocation.watchPosition(
      (pos) => this.handleSample(pos),
      (err) => this.cbs.onError?.(err),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 15_000 },
    );
  }

  async stop(): Promise<string> {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    if (this.wakeLock) {
      try {
        await this.wakeLock.release();
      } catch {}
      this.wakeLock = null;
    }
    return this.encodeTrack();
  }

  private async handleSample(pos: GeolocationPosition): Promise<void> {
    const sample: Sample = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      speed: pos.coords.speed ?? null,
      timestamp: pos.timestamp,
    };

    if (sample.accuracy > this.MAX_ACCURACY_M) return;
    if (sample.speed != null && sample.speed > this.MAX_SPEED_MPS) return;

    if (this.lastKept) {
      const dtMs = sample.timestamp - this.lastKept.timestamp;
      const distM = haversineM(this.lastKept, sample);
      if (dtMs < this.MIN_INTERVAL_MS && distM < this.MIN_DISTANCE_M) return;
    }

    this.lastKept = sample;
    this.cbs.onSample?.(sample);
    await walkerDb().walkPoints.add({
      walkId: this.walkId,
      lat: sample.lat,
      lng: sample.lng,
      accuracy: sample.accuracy,
      timestamp: sample.timestamp,
    });
  }

  private async encodeTrack(): Promise<string> {
    const rows = await walkerDb()
      .walkPoints.where('walkId')
      .equals(this.walkId)
      .sortBy('timestamp');

    if (rows.length < 2) return '';

    const points = rows.map((r: WalkPointRow) => ({ x: r.lat, y: r.lng }));
    const simplified = simplify(points, 1e-5, true);
    const coords = simplified.map<[number, number]>((p) => [p.x, p.y]);
    return polyline.encode(coords, 6);
  }
}

function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
