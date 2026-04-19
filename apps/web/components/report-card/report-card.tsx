/**
 * The Report Card — the emotional payoff of the whole product.
 *
 * Anatomy (see plan §Design Direction and research on Rover/Wag):
 *   1. Hero image + date
 *   2. Leaflet map with decoded polyline (dynamically imported — Leaflet is browser-only)
 *   3. Duration / distance / pace numerals
 *   4. Flag pill badges (peed, pooped, ate, drank_water)
 *   5. Walker note
 *   6. Photo grid
 */
import { Badge } from '@/components/ui/badge';
import type { VisitReport, Walk } from '@/lib/db/schema';

import { RouteMapLoader } from './route-map-loader';

const FLAG_EMOJI: Record<string, string> = {
  peed: '💧',
  pooped: '💩',
  ate: '🦴',
  drank_water: '🫗',
  pooped_multiple: '💩💩',
  pulled_on_leash: '🪢',
  well_behaved: '⭐',
};

const FLAG_LABEL: Record<string, string> = {
  peed: 'Peed',
  pooped: 'Pooped',
  ate: 'Had a treat',
  drank_water: 'Drank water',
  pooped_multiple: 'Multiple poops',
  pulled_on_leash: 'Pulled on leash',
  well_behaved: 'Very good',
};

export interface ReportCardProps {
  walk: Walk;
  report: VisitReport;
}

export function ReportCard({ walk, report }: ReportCardProps) {
  const duration =
    walk.startedAt && walk.endedAt
      ? Math.round((new Date(walk.endedAt).getTime() - new Date(walk.startedAt).getTime()) / 60000)
      : walk.durationMinutes;

  const heroPhoto = report.photoUrls[0];
  const activeFlags = Object.entries(report.flags ?? {}).filter(([, v]) => Boolean(v));

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      {/* Hero */}
      <header className="relative aspect-[4/3] w-full bg-sage-100">
        {heroPhoto ? (
          <img
            src={heroPhoto}
            alt={`${walk.id} hero`}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-6xl">🐾</div>
        )}
      </header>

      <div className="space-y-5 p-6">
        <div>
          <p className="font-display text-2xl tracking-tight">
            {new Date(walk.scheduledAt).toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </p>
          <p className="text-sm text-muted-foreground">
            {duration} min walk ·{' '}
            {walk.startedAt
              ? new Date(walk.startedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'time pending'}
          </p>
        </div>

        {report.routePolyline ? <RouteMapLoader encodedPolyline={report.routePolyline} /> : null}

        {activeFlags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {activeFlags.map(([key]) => (
              <Badge key={key} variant="secondary" className="gap-1 text-sm">
                <span aria-hidden>{FLAG_EMOJI[key] ?? '·'}</span>
                {FLAG_LABEL[key] ?? key}
              </Badge>
            ))}
          </div>
        ) : null}

        {report.note ? (
          <p className="rounded-lg bg-cream-50 p-4 text-sm leading-relaxed text-foreground">
            {report.note}
          </p>
        ) : null}

        {report.photoUrls.length > 1 ? (
          <div className="grid grid-cols-3 gap-2">
            {report.photoUrls.slice(1).map((url) => (
              <img
                key={url}
                src={url}
                alt="walk"
                className="aspect-square w-full rounded-md object-cover"
              />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
