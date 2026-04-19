'use client';

/**
 * Web Push subscribe UX.
 *
 * Hard requirements from plan §5 (iOS 16.4+):
 *   - `pushManager` is undefined until the site is installed to Home Screen.
 *     We do NOT show the opt-in prompt in a regular browser tab on iOS — it would
 *     train users to deny permissions that don't work.
 *   - `applicationServerKey` must be a Uint8Array, not a base64 string.
 *   - Server stores the subscription and uses `web-push` with a VAPID `mailto:` subject.
 */
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { publicEnv } from '@/lib/env.client';

type Status = 'unknown' | 'unsupported' | 'prompt' | 'granted' | 'denied' | 'subscribed';

export function PushSubscribeButton() {
  const [status, setStatus] = useState<Status>('unknown');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const hasPush = 'serviceWorker' in navigator && 'PushManager' in window;
    const vapid = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

    if (!hasPush || !vapid || !standalone) {
      setStatus('unsupported');
      return;
    }

    navigator.serviceWorker.ready.then(async (reg) => {
      const existing = await reg.pushManager.getSubscription();
      if (existing) return setStatus('subscribed');
      setStatus((Notification.permission as Status) || 'prompt');
    });
  }, []);

  if (status === 'unsupported') {
    return (
      <p className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
        Push notifications are available after you install the app to your home screen.
      </p>
    );
  }

  if (status === 'subscribed') {
    return (
      <p className="rounded-md bg-sage-50 p-3 text-xs text-sage-700">
        🔔 You&apos;re subscribed to walk updates.
      </p>
    );
  }

  async function subscribe() {
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const vapid = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapid) throw new Error('VAPID public key missing');

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid),
      });

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error(`subscribe failed: ${res.status}`);
      setStatus('subscribed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subscribe failed');
    }
  }

  return (
    <div className="rounded-md border border-border bg-card p-4 text-sm">
      <p className="font-medium">Get walk reports the moment they land</p>
      <p className="mt-1 text-muted-foreground">Quick push notification, no email spam.</p>
      <Button size="sm" variant="accent" className="mt-3" onClick={subscribe}>
        Turn on notifications
      </Button>
      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw =
    typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('binary');
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) arr[i] = raw.charCodeAt(i);
  return arr;
}
