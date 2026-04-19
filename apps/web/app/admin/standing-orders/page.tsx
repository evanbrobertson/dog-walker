import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';
import { formatCents } from '@/lib/utils';
import { eq } from 'drizzle-orm';

export const metadata = { title: 'Standing orders' };
export const dynamic = 'force-dynamic';

export default async function StandingOrdersPage() {
  const rows = await db
    .select({
      order: schema.standingOrders,
      service: schema.serviceTypes,
      household: schema.households,
    })
    .from(schema.standingOrders)
    .innerJoin(schema.serviceTypes, eq(schema.standingOrders.serviceTypeId, schema.serviceTypes.id))
    .innerJoin(schema.households, eq(schema.standingOrders.householdId, schema.households.id));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Standing orders</h1>
        <p className="text-muted-foreground">
          Recurring walks. The nightly materialization cron expands these into concrete `Walk` rows
          for the next 14 days.
        </p>
      </header>

      <div className="grid gap-3">
        {rows.map(({ order, service, household }) => (
          <Card key={order.id}>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle>
                  <Link href={`/admin/households/${household.id}`} className="hover:underline">
                    {household.name}
                  </Link>
                </CardTitle>
                <CardDescription>
                  {service.name} · {(order.recurrence?.days ?? []).join(', ')} @{' '}
                  {order.recurrence?.time}
                </CardDescription>
              </div>
              <Badge variant={order.status === 'active' ? 'success' : 'secondary'}>
                {order.status}
              </Badge>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {formatCents(order.priceCents)} / walk · from {order.startDate}
              {order.endDate ? ` through ${order.endDate}` : ''}
            </CardContent>
          </Card>
        ))}
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No standing orders yet.</p>
        ) : null}
      </div>
    </div>
  );
}
