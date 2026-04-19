import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db } from '@/lib/db/client';
import { sql } from 'drizzle-orm';

export const metadata = { title: 'Sync health' };
export const dynamic = 'force-dynamic';

export default async function SyncHealthPage() {
  const [pendingRaw, deadRaw, webhooksRaw] = await Promise.all([
    db.execute(
      sql`select id, aggregate_type, op, attempts, last_error, created_at, available_at
          from app.outbox_events
          where delivered_at is null
          order by created_at desc
          limit 25`,
    ),
    db.execute(
      sql`select id, aggregate_type, op, attempts, last_error, created_at
          from app.outbox_dead
          order by created_at desc
          limit 25`,
    ),
    db.execute(
      sql`select id, provider, event_type, received_at, processed_at, processing_error
          from app.webhook_events
          order by received_at desc
          limit 25`,
    ),
  ]);
  const pending = pendingRaw as unknown as Array<Record<string, unknown>>;
  const dead = deadRaw as unknown as Array<Record<string, unknown>>;
  const webhooks = webhooksRaw as unknown as Array<Record<string, unknown>>;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Sync health</h1>
        <p className="text-muted-foreground">
          Outbox + inbox state. If rows accumulate, Cal or Invoice Ninja is unreachable or
          credentials are bad — investigate in OPERATIONS.md.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Pending outbox</CardTitle>
          <CardDescription>{pending.length} of most recent 25</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {pending.length === 0 ? <p className="text-muted-foreground">All delivered.</p> : null}
          {pending.map((row) => (
            <div
              key={String(row.id)}
              className="flex items-center justify-between rounded-md border border-border bg-card p-3"
            >
              <div>
                <span className="font-mono text-xs">{String(row.aggregate_type)}</span>
                <span className="mx-2">·</span>
                <span className="font-mono text-xs">{String(row.op)}</span>
                {row.last_error ? (
                  <p className="mt-1 text-xs text-destructive">{String(row.last_error)}</p>
                ) : null}
              </div>
              <Badge variant={Number(row.attempts) > 3 ? 'destructive' : 'secondary'}>
                {String(row.attempts)} attempt(s)
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dead-letter</CardTitle>
          <CardDescription>Outbox events that exceeded retry budget</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {dead.length === 0 ? <p className="text-muted-foreground">Nothing dead.</p> : null}
          {dead.map((row) => (
            <div
              key={String(row.id)}
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3"
            >
              <span className="font-mono text-xs">{String(row.op)}</span>
              <p className="mt-1 text-xs text-destructive">{String(row.last_error)}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent webhooks</CardTitle>
          <CardDescription>Inbound from Cal + Invoice Ninja</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {webhooks.length === 0 ? (
            <p className="text-muted-foreground">No webhooks received.</p>
          ) : null}
          {webhooks.map((row) => (
            <div
              key={String(row.id)}
              className="flex items-center justify-between rounded-md border border-border bg-card p-3"
            >
              <div>
                <Badge variant="secondary">{String(row.provider)}</Badge>
                <span className="ml-2 font-mono text-xs">{String(row.event_type)}</span>
              </div>
              {row.processed_at ? (
                <Badge variant="success">processed</Badge>
              ) : row.processing_error ? (
                <Badge variant="destructive">failed</Badge>
              ) : (
                <Badge variant="secondary">pending</Badge>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
