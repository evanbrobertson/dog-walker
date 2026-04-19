'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { GpsRecorder } from '@/lib/gps/recorder';
import { installFlushHooks, walkerDb } from '@/lib/offline/queue';

export interface ActiveWalkProps {
  walkId: string;
  householdName: string;
  startedAt: string | null;
  plannedDurationMinutes: number;
}

export function ActiveWalk({
  walkId,
  householdName,
  startedAt,
  plannedDurationMinutes,
}: ActiveWalkProps) {
  const router = useRouter();
  const recorderRef = useRef<GpsRecorder | null>(null);

  const [recording, setRecording] = useState(false);
  const [sampleCount, setSampleCount] = useState(0);
  const [photoCount, setPhotoCount] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const startedAtDate = useMemo(() => (startedAt ? new Date(startedAt) : new Date()), [startedAt]);

  useEffect(() => {
    installFlushHooks();
    walkerDb().uploads.where('walkId').equals(walkId).count().then(setPhotoCount);

    const recorder = new GpsRecorder(walkId, {
      onSample: () => setSampleCount((c) => c + 1),
      onError: (err) => setGpsError(err.message),
    });
    recorderRef.current = recorder;
    void recorder.start().then(() => setRecording(true));

    const tick = setInterval(() => {
      setElapsedSec(Math.round((Date.now() - startedAtDate.getTime()) / 1000));
    }, 1000);

    return () => {
      clearInterval(tick);
      void recorder.stop();
    };
  }, [walkId, startedAtDate]);

  const takePhoto = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const clientId = crypto.randomUUID();
      await walkerDb().uploads.add({
        walkId,
        clientId,
        blob: file,
        contentType: file.type,
        createdAt: Date.now(),
        attempts: 0,
      });
      setPhotoCount((c) => c + 1);
    },
    [walkId],
  );

  const stopAndNavigate = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const encoded = await recorder.stop();
    setRecording(false);
    sessionStorage.setItem(`walk:${walkId}:polyline`, encoded);
    router.push(`/walker/walks/${walkId}/report`);
  }, [router, walkId]);

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pb-8 pt-10">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">In progress</p>
          <h1 className="font-display text-2xl tracking-tight">{householdName}</h1>
        </div>
        <Badge variant={recording ? 'accent' : 'secondary'}>{recording ? 'REC' : 'Paused'}</Badge>
      </header>

      <Card>
        <CardHeader>
          <div className="flex items-baseline justify-between">
            <div>
              <CardDescription>Elapsed</CardDescription>
              <CardTitle className="font-mono text-4xl">{formatElapsed(elapsedSec)}</CardTitle>
            </div>
            <p className="text-xs text-muted-foreground">/ {plannedDurationMinutes}:00</p>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 pt-2 text-sm">
          <Stat label="GPS samples" value={sampleCount} />
          <Stat label="Photos" value={photoCount} />
        </CardContent>
      </Card>

      {gpsError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          GPS: {gpsError} — tap &amp; hold the app open, accept the location prompt.
        </div>
      ) : null}

      <label
        htmlFor="walk-photo"
        className="flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-border bg-card py-10 text-center"
      >
        <input
          id="walk-photo"
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          className="hidden"
          onChange={async (e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            for (const f of files) await takePhoto(f);
            e.currentTarget.value = '';
          }}
        />
        <div>
          <p className="font-medium">📸 Take a photo</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Saved locally, syncs when you&apos;re online.
          </p>
        </div>
      </label>

      <div className="sticky bottom-24 flex flex-col gap-2">
        <Button onClick={stopAndNavigate} variant="accent" size="lg" className="w-full">
          End walk &amp; write report
        </Button>
        <Button asChild variant="ghost" size="sm" className="w-full">
          <Link href={`/walker/walks/${walkId}`}>Back (keep recording)</Link>
        </Button>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        Keep this screen on. GPS stops when the screen locks on iOS.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-display text-2xl">{value}</p>
    </div>
  );
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}
