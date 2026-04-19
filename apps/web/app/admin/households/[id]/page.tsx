import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';
import { desc, eq } from 'drizzle-orm';

export const metadata = { title: 'Household' };
export const dynamic = 'force-dynamic';

export default async function HouseholdDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [household] = await db.select().from(schema.households).where(eq(schema.households.id, id));
  if (!household) notFound();

  const [pets, humans, standingOrders, recentWalks] = await Promise.all([
    db.select().from(schema.pets).where(eq(schema.pets.householdId, id)),
    db.select().from(schema.humans).where(eq(schema.humans.householdId, id)),
    db.select().from(schema.standingOrders).where(eq(schema.standingOrders.householdId, id)),
    db
      .select()
      .from(schema.walks)
      .where(eq(schema.walks.householdId, id))
      .orderBy(desc(schema.walks.scheduledAt))
      .limit(10),
  ]);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs text-muted-foreground">
          <Link href="/admin/households" className="hover:underline">
            ← Households
          </Link>
        </p>
        <h1 className="font-display text-3xl tracking-tight">{household.name}</h1>
        <p className="text-muted-foreground">{household.address ?? '(no address)'}</p>
        {household.accessNotes ? (
          <p className="max-w-prose rounded-md border border-border bg-cream-50 p-3 text-sm">
            <strong className="font-medium">Access:</strong> {household.accessNotes}
          </p>
        ) : null}
      </header>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl">Humans</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {humans.map((h) => (
            <Card key={h.id}>
              <CardHeader>
                <CardTitle className="text-lg">{h.name}</CardTitle>
                <CardDescription>{h.email ?? h.phone ?? '—'}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center gap-2 text-xs text-muted-foreground">
                {h.isPrimaryBillingContact ? <Badge variant="accent">Primary billing</Badge> : null}
                {h.invoiceNinjaClientId ? (
                  <Badge variant="secondary">Invoice Ninja linked</Badge>
                ) : null}
              </CardContent>
            </Card>
          ))}
          {humans.length === 0 ? (
            <p className="text-sm text-muted-foreground">No humans on file yet.</p>
          ) : null}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Pets</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {pets.map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle className="text-lg">
                  <Link href={`/admin/pets/${p.id}`} className="hover:underline">
                    {p.name}
                  </Link>
                </CardTitle>
                <CardDescription>
                  {p.breed ?? 'Dog'}
                  {p.weightLbs ? ` · ${p.weightLbs} lb` : ''}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm">
                {p.temperamentNotes ? <p>{p.temperamentNotes}</p> : null}
                {p.medicalNotes ? (
                  <p className="mt-1 text-destructive">⚕ {p.medicalNotes}</p>
                ) : null}
              </CardContent>
            </Card>
          ))}
          {pets.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pets on file.</p>
          ) : null}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Standing orders</h2>
        <div className="grid gap-3">
          {standingOrders.map((so) => (
            <Card key={so.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg">
                    {(so.recurrence?.days ?? []).join(', ')} @ {so.recurrence?.time}
                  </CardTitle>
                  <CardDescription>From {so.startDate}</CardDescription>
                </div>
                <Badge variant={so.status === 'active' ? 'success' : 'secondary'}>
                  {so.status}
                </Badge>
              </CardHeader>
            </Card>
          ))}
          {standingOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              None.{' '}
              <Button asChild variant="link" className="h-auto p-0">
                <Link href="/admin/standing-orders/new">Create one</Link>
              </Button>
            </p>
          ) : null}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Recent walks</h2>
        <div className="grid gap-2 text-sm">
          {recentWalks.map((w) => (
            <div
              key={w.id}
              className="flex items-center justify-between rounded-md border border-border bg-card p-3"
            >
              <span>{new Date(w.scheduledAt).toLocaleString()}</span>
              <Badge variant={w.status === 'completed' ? 'success' : 'secondary'}>{w.status}</Badge>
            </div>
          ))}
          {recentWalks.length === 0 ? <p className="text-muted-foreground">No walks yet.</p> : null}
        </div>
      </section>
    </div>
  );
}
