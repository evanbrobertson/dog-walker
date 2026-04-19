import { and, eq, gte } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requireOwner } from '@/lib/auth/session';
import { db, schema } from '@/lib/db/client';

export const metadata = { title: 'Schedule' };
export const dynamic = 'force-dynamic';

export default async function SchedulePage() {
  const session = await requireOwner();
  if (!session.householdId) redirect('/login');

  const orders = await db
    .select({
      order: schema.standingOrders,
      service: schema.serviceTypes,
    })
    .from(schema.standingOrders)
    .innerJoin(schema.serviceTypes, eq(schema.standingOrders.serviceTypeId, schema.serviceTypes.id))
    .where(eq(schema.standingOrders.householdId, session.householdId));

  const upcomingWalks = await db
    .select()
    .from(schema.walks)
    .where(
      and(
        eq(schema.walks.householdId, session.householdId),
        gte(schema.walks.scheduledAt, new Date()),
      ),
    )
    .orderBy(schema.walks.scheduledAt)
    .limit(14);

  async function pauseOrder(formData: FormData) {
    'use server';
    const session = await requireOwner();
    if (!session.householdId) redirect('/login');
    const orderId = String(formData.get('order_id'));
    const action = String(formData.get('action'));
    await db
      .update(schema.standingOrders)
      .set({ status: action === 'pause' ? 'paused' : 'active' })
      .where(
        and(
          eq(schema.standingOrders.id, orderId),
          eq(schema.standingOrders.householdId, session.householdId),
        ),
      );
    revalidatePath('/app/schedule');
  }

  async function skipDate(formData: FormData) {
    'use server';
    await requireOwner();
    const orderId = String(formData.get('order_id'));
    const date = String(formData.get('date'));
    if (!orderId || !date) return;
    await db
      .insert(schema.standingOrderExceptions)
      .values({ standingOrderId: orderId, exceptionDate: date, type: 'skip' })
      .onConflictDoNothing();
    revalidatePath('/app/schedule');
  }

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 pb-8 pt-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Schedule</h1>
        <p className="text-sm text-muted-foreground">Pause, skip, or add a one-off walk.</p>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-lg">Standing orders</h2>
        {orders.map(({ order, service }) => (
          <Card key={order.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-lg">{service.name}</CardTitle>
                  <CardDescription>
                    {(order.recurrence?.days ?? []).join(', ')} @ {order.recurrence?.time}
                  </CardDescription>
                </div>
                <Badge variant={order.status === 'active' ? 'success' : 'secondary'}>
                  {order.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <form action={pauseOrder} className="flex gap-2">
                <input type="hidden" name="order_id" value={order.id} />
                <input
                  type="hidden"
                  name="action"
                  value={order.status === 'active' ? 'pause' : 'resume'}
                />
                <Button type="submit" size="sm" variant="outline">
                  {order.status === 'active' ? 'Pause' : 'Resume'}
                </Button>
              </form>

              {order.status === 'active' ? (
                <form action={skipDate} className="flex items-end gap-2">
                  <input type="hidden" name="order_id" value={order.id} />
                  <div className="flex-1 space-y-1">
                    <Label htmlFor={`skip-${order.id}`} className="text-xs">
                      Skip a date
                    </Label>
                    <Input id={`skip-${order.id}`} name="date" type="date" required />
                  </div>
                  <Button type="submit" size="sm" variant="ghost">
                    Skip
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        ))}
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No standing orders set up.</p>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-lg">Upcoming 2 weeks</h2>
        <div className="space-y-2 text-sm">
          {upcomingWalks.map((w) => (
            <div
              key={w.id}
              className="flex items-center justify-between rounded-md border border-border bg-card p-3"
            >
              <div>
                <p>
                  {new Date(w.scheduledAt).toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(w.scheduledAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <Badge variant={w.status === 'scheduled' ? 'secondary' : 'outline'}>{w.status}</Badge>
            </div>
          ))}
          {upcomingWalks.length === 0 ? (
            <p className="text-center text-muted-foreground">Quiet for now.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
