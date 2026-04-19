/// <reference lib="webworker" />
/**
 * Serwist service worker source. Compiled to public/sw.js at build time by @serwist/next.
 *
 * Strategy:
 *  - Precache static assets from the Next build manifest.
 *  - NetworkFirst for API GETs — fresh data when online, cached fallback when offline.
 *  - StaleWhileRevalidate for images/fonts.
 *  - Write operations are NOT cached; the walker PWA queues them in IndexedDB (Dexie)
 *    and flushes on `visibilitychange` + `online`. See lib/offline/queue.ts.
 *
 * Push handler wakes up even when the page is closed; click dispatches to the app.
 */
import { defaultCache } from '@serwist/next/worker';
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { Serwist } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  icon?: string;
  tag?: string;
}

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
});

serwist.addEventListeners();

// --- Web Push ---------------------------------------------------------------
self.addEventListener('push', (event: PushEvent) => {
  let data: PushPayload = {};
  try {
    data = (event.data?.json() ?? {}) as PushPayload;
  } catch {
    data = { title: 'Dog Walker', body: event.data?.text() ?? '' };
  }

  event.waitUntil(
    self.registration.showNotification(data.title ?? 'Dog Walker', {
      body: data.body,
      icon: data.icon ?? '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      tag: data.tag,
      data: { url: data.url ?? '/app' },
    }),
  );
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const url = (event.notification.data as { url?: string })?.url ?? '/app';
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients: ReadonlyArray<WindowClient>) => {
        const existing = clients.find((c: WindowClient) => c.url.includes(url));
        if (existing) return existing.focus();
        return self.clients.openWindow(url);
      }),
  );
});
