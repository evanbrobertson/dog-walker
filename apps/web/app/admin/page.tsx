import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';
import { count, eq, sql } from 'drizzle-orm';

export const metadata = { title: 'Admin' };
export const dynamic = 'force-dynamic';

export default async function AdminDashboard() {
  const [households] = await db.select({ value: count() }).from(schema.households);
  const [pets] = await db
    .select({ value: count() })
    .from(schema.pets)
    .where(eq(schema.pets.active, true));
  const [upcomingWalks] = await db
    .select({ value: count() })
    .from(schema.walks)
    .where(sql`${schema.walks.status} = 'scheduled' and ${schema.walks.scheduledAt} > now()`);
  const [pendingOutbox] = (await db.execute(
    sql`select count(*)::int as value from app.outbox_events where delivered_at is null`,
  )) as unknown as Array<{ value: number }>;

  const stats = [
    { label: 'Households', value: households?.value ?? 0 },
    { label: 'Active pets', value: pets?.value ?? 0 },
    { label: 'Upcoming walks', value: upcomingWalks?.value ?? 0 },
    { label: 'Pending sync events', value: pendingOutbox?.value ?? 0 },
  ];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Today</h1>
        <p className="text-muted-foreground">Solo-operator command center.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-2">
              <CardDescription>{s.label}</CardDescription>
              <CardTitle>{s.value}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">&nbsp;</CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
