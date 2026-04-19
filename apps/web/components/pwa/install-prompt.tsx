'use client';

/**
 * PWA install prompt.
 *
 * Two flavours based on platform:
 *   - iOS Safari: no `beforeinstallprompt` exists. We show a "Add to Home Screen" card
 *     with the share-sheet arrow. CRITICAL per the plan's research: on iOS, Web Push
 *     only works when the site is installed to Home Screen. Our push-subscribe flow
 *     won't even be offered until we detect standalone mode.
 *   - Chrome/Android/desktop: we capture `beforeinstallprompt` and offer a native-ish
 *     install button.
 *
 * Renders nothing once the app is running in standalone mode.
 */
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallPrompt() {
  const [standalone, setStandalone] = useState(false);
  const [iosSafari, setIosSafari] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setStandalone(isStandalone);

    const ua = window.navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua);
    setIosSafari(isIos);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (standalone || dismissed) return null;

  if (iosSafari) {
    return (
      <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm">
        <p className="font-medium">Install to Home Screen</p>
        <p className="mt-1 text-muted-foreground">
          Tap{' '}
          <span aria-label="share" className="mx-1">
            &#x2B06;
          </span>{' '}
          then <strong>Add to Home Screen</strong> — you&apos;ll get push notifications for walk
          reports.
        </p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="mt-2 text-xs text-muted-foreground underline"
        >
          Not now
        </button>
      </div>
    );
  }

  if (!deferred) return null;

  return (
    <div className="flex items-center justify-between rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm">
      <div>
        <p className="font-medium">Install the app</p>
        <p className="text-muted-foreground">Quicker access, push notifications.</p>
      </div>
      <Button
        size="sm"
        variant="accent"
        onClick={async () => {
          await deferred.prompt();
          const { outcome } = await deferred.userChoice;
          if (outcome !== 'accepted') setDismissed(true);
          setDeferred(null);
        }}
      >
        Install
      </Button>
    </div>
  );
}
