/**
 * Client-side offline write queue backed by Dexie (IndexedDB).
 *
 * Why: iOS Safari does NOT support Workbox Background Sync — the moment the screen
 * locks or the app goes to the background, any sync worker stops. So our queue
 * flushes on `visibilitychange` and `online` events instead. Chrome/Android pick
 * up the same hooks plus BackgroundSync if they want it.
 *
 * Schema v1:
 *   - `walkPoints`: GPS samples per walk-session, not yet encoded
 *   - `uploads`:    photo blobs to POST as multipart
 *   - `reports`:    pending report submissions (end + flags + note)
 */
import Dexie, { type Table } from 'dexie';

export interface WalkPointRow {
  id?: number;
  walkId: string;
  lat: number;
  lng: number;
  accuracy: number;
  timestamp: number;
}

export interface PendingUpload {
  id?: number;
  walkId: string;
  clientId: string; // client-generated UUID for idempotency
  blob: Blob;
  contentType: string;
  createdAt: number;
  attempts: number;
}

export interface PendingReport {
  id?: number;
  walkId: string;
  endedAt: string;
  routePolyline: string;
  flags: Record<string, boolean>;
  note: string | null;
  photoClientIds: string[];
  createdAt: number;
  attempts: number;
}

class WalkerDB extends Dexie {
  walkPoints!: Table<WalkPointRow>;
  uploads!: Table<PendingUpload>;
  reports!: Table<PendingReport>;

  constructor() {
    super('dog-walker-walker-v1');
    this.version(1).stores({
      walkPoints: '++id, walkId, timestamp',
      uploads: '++id, walkId, clientId, createdAt',
      reports: '++id, walkId, createdAt',
    });
  }
}

let _db: WalkerDB | null = null;
export function walkerDb(): WalkerDB {
  if (typeof window === 'undefined') {
    throw new Error('walkerDb is browser-only');
  }
  if (!_db) _db = new WalkerDB();
  return _db;
}

/**
 * Flush pending uploads + reports. Safe to call repeatedly.
 * Returns counts for UI feedback.
 */
export async function flushQueue(): Promise<{ uploads: number; reports: number; failed: number }> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { uploads: 0, reports: 0, failed: 0 };
  }
  const db = walkerDb();
  let uploads = 0;
  let reports = 0;
  let failed = 0;

  for (const up of await db.uploads.toArray()) {
    try {
      const fd = new FormData();
      fd.append('walkId', up.walkId);
      fd.append('clientId', up.clientId);
      fd.append('file', up.blob, `${up.clientId}.jpg`);
      const res = await fetch('/api/walker/upload', { method: 'POST', body: fd });
      if (!res.ok) throw new Error(`upload ${res.status}`);
      if (up.id != null) await db.uploads.delete(up.id);
      uploads += 1;
    } catch {
      if (up.id != null) {
        await db.uploads.update(up.id, { attempts: up.attempts + 1 });
      }
      failed += 1;
    }
  }

  for (const rep of await db.reports.toArray()) {
    try {
      const res = await fetch(`/api/walker/walks/${rep.walkId}/complete`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          endedAt: rep.endedAt,
          routePolyline: rep.routePolyline,
          flags: rep.flags,
          note: rep.note,
          photoClientIds: rep.photoClientIds,
        }),
      });
      if (!res.ok) throw new Error(`complete ${res.status}`);
      if (rep.id != null) await db.reports.delete(rep.id);
      reports += 1;
    } catch {
      if (rep.id != null) {
        await db.reports.update(rep.id, { attempts: rep.attempts + 1 });
      }
      failed += 1;
    }
  }

  return { uploads, reports, failed };
}

/**
 * Wire up auto-flush on reconnect and tab-foreground. Call once per app load.
 */
export function installFlushHooks(): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => void flushQueue();
  window.addEventListener('online', handler);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') handler();
  });
  return () => {
    window.removeEventListener('online', handler);
  };
}
