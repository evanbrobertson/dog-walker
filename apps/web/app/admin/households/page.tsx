import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { db, schema } from '@/lib/db/client';
import { asc, count, eq } from 'drizzle-orm';

export const metadata = { title: 'Households' };
export const dynamic = 'force-dynamic';

export default async function HouseholdsPage() {
  const households = await db
    .select({
      id: schema.households.id,
      name: schema.households.name,
      address: schema.households.address,
      createdAt: schema.households.createdAt,
    })
    .from(schema.households)
    .orderBy(asc(schema.households.name));

  const petCounts = new Map<string, number>();
  if (households.length > 0) {
    const rows = await db
      .select({ householdId: schema.pets.householdId, n: count() })
      .from(schema.pets)
      .where(eq(schema.pets.active, true))
      .groupBy(schema.pets.householdId);
    for (const r of rows) petCounts.set(r.householdId, Number(r.n));
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl tracking-tight">Households</h1>
          <p className="text-muted-foreground">{households.length} total</p>
        </div>
        <Button asChild variant="accent">
          <Link href="/admin/households/new">New household</Link>
        </Button>
      </div>

      <div className="grid gap-3">
        {households.map((h) => (
          <Card key={h.id}>
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <Link
                  href={`/admin/households/${h.id}`}
                  className="font-display text-xl hover:underline"
                >
                  {h.name}
                </Link>
                <p className="text-sm text-muted-foreground">{h.address ?? '(no address)'}</p>
              </div>
              <span className="text-xs text-muted-foreground">
                {petCounts.get(h.id) ?? 0} active pet(s)
              </span>
            </CardHeader>
            <CardContent className="pt-0 text-xs text-muted-foreground">
              Added {new Date(h.createdAt).toLocaleDateString()}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
