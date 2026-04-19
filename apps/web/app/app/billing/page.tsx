import { desc, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireOwner } from '@/lib/auth/session';
import { db, schema } from '@/lib/db/client';
import { env } from '@/lib/env';
import { formatCents } from '@/lib/utils';

export const metadata = { title: 'Billing' };
export const dynamic = 'force-dynamic';

export default async function BillingPage() {
  const session = await requireOwner();
  if (!session.householdId) redirect('/login');

  const cycles = await db
    .select()
    .from(schema.billingCycles)
    .where(eq(schema.billingCycles.householdId, session.householdId))
    .orderBy(desc(schema.billingCycles.periodStart))
    .limit(24);

  const badgeVariantFor = (status: string): 'success' | 'secondary' | 'destructive' | 'outline' => {
    if (status === 'paid') return 'success';
    if (status === 'overdue') return 'destructive';
    if (status === 'sent') return 'secondary';
    return 'outline';
  };

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 pb-8 pt-10">
      <header>
        <h1 className="font-display text-3xl tracking-tight">Billing</h1>
        <p className="text-sm text-muted-foreground">
          Weekly in-arrears — we send an invoice Sunday night for the walks that happened.
        </p>
      </header>

      <div className="space-y-3">
        {cycles.map((cycle) => (
          <Card key={cycle.id}>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-lg">
                    {new Date(cycle.periodStart).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    –{' '}
                    {new Date(cycle.periodEnd).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </CardTitle>
                  <CardDescription>{formatCents(cycle.totalCents)}</CardDescription>
                </div>
                <Badge variant={badgeVariantFor(cycle.status)}>{cycle.status}</Badge>
              </div>
            </CardHeader>
            {cycle.invoiceNinjaInvoiceId && env.INVOICE_NINJA_BASE_URL ? (
              <CardContent className="pt-0">
                <a
                  href={`${env.INVOICE_NINJA_BASE_URL}/client/invoices/${cycle.invoiceNinjaInvoiceId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-primary underline-offset-4 hover:underline"
                >
                  View invoice &amp; pay →
                </a>
              </CardContent>
            ) : null}
          </Card>
        ))}
        {cycles.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground">
            No invoices yet — your first one will land on the Sunday after your first walk.
          </p>
        ) : null}
      </div>
    </div>
  );
}
