'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { flushQueue, walkerDb } from '@/lib/offline/queue';
import { cn } from '@/lib/utils';

const FLAGS: Array<{ key: string; label: string; emoji: string }> = [
  { key: 'peed', label: 'Peed', emoji: '💧' },
  { key: 'pooped', label: 'Pooped', emoji: '💩' },
  { key: 'pooped_multiple', label: '2+ poops', emoji: '💩💩' },
  { key: 'drank_water', label: 'Drank water', emoji: '🫗' },
  { key: 'ate', label: 'Treat', emoji: '🦴' },
  { key: 'pulled_on_leash', label: 'Pulled', emoji: '🪢' },
  { key: 'well_behaved', label: 'Very good', emoji: '⭐' },
];

export interface ReportFormProps {
  walkId: string;
  householdName: string;
}

export function ReportForm({ walkId, householdName }: ReportFormProps) {
  const router = useRouter();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [photoCount, setPhotoCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    walkerDb().uploads.where('walkId').equals(walkId).count().then(setPhotoCount);
  }, [walkId]);

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const polylineStr = sessionStorage.getItem(`walk:${walkId}:polyline`) ?? '';
      const endedAt = new Date().toISOString();
      const pendingUploads = await walkerDb().uploads.where('walkId').equals(walkId).toArray();
      const photoClientIds = pendingUploads.map((u) => u.clientId);

      await walkerDb().reports.add({
        walkId,
        endedAt,
        routePolyline: polylineStr,
        flags,
        note: note.trim() || null,
        photoClientIds,
        createdAt: Date.now(),
        attempts: 0,
      });

      await flushQueue();
      sessionStorage.removeItem(`walk:${walkId}:polyline`);
      router.push('/walker');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pb-8 pt-10">
      <header>
        <p className="text-xs text-muted-foreground">Wrap-up</p>
        <h1 className="font-display text-3xl tracking-tight">How did it go?</h1>
        <p className="text-sm text-muted-foreground">{householdName}</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Quick flags</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {FLAGS.map((f) => {
            const active = Boolean(flags[f.key]);
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFlags((prev) => ({ ...prev, [f.key]: !prev[f.key] }))}
                className={cn(
                  'flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors',
                  active
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-card text-foreground hover:bg-muted',
                )}
                aria-pressed={active}
              >
                <span aria-hidden>{f.emoji}</span>
                {f.label}
              </button>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Note for the owner</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Biscuit was an absolute gentleman today. Chased exactly zero squirrels."
            rows={4}
          />
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        📸 {photoCount} photo(s) queued — they&apos;ll upload automatically.
      </p>

      {error ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="sticky bottom-24 flex flex-col gap-2">
        <Button
          onClick={submit}
          disabled={submitting}
          variant="accent"
          size="lg"
          className="w-full"
        >
          {submitting ? 'Submitting…' : 'Send to owner'}
        </Button>
      </div>
    </div>
  );
}
