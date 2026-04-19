/**
 * Typed Invoice Ninja v5 client.
 *
 * Critical notes from the plan's research:
 *   * All IDs are HASHED STRINGS, not integers. Using integer IDs silently fails validation.
 *   * No native idempotency header; build idempotency into the caller via our outbox + the
 *     (household_id, period_start) UNIQUE constraint on BillingCycle.
 *   * Auth header spelled `X-API-TOKEN` (Invoice Ninja accepts any case but this is canonical).
 *
 * Docs: https://api-docs.invoicing.co/
 */
import 'server-only';
import { z } from 'zod';

import { env } from '@/lib/env';

export class InvoiceNinjaClient {
  constructor(
    private readonly baseUrl: string = env.INVOICE_NINJA_BASE_URL ?? 'http://localhost:8080',
    private readonly token: string | undefined = env.INVOICE_NINJA_API_TOKEN,
  ) {}

  private async request<T>(path: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
    if (!this.token) throw new Error('INVOICE_NINJA_API_TOKEN is not configured.');
    const headers = new Headers(init.headers);
    headers.set('X-API-TOKEN', this.token);
    headers.set('content-type', 'application/json');
    headers.set('accept', 'application/json');
    headers.set('X-Requested-With', 'XMLHttpRequest');

    const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new InvoiceNinjaError(res.status, text || res.statusText);
    }
    return schema.parse(await res.json());
  }

  async createClient(input: CreateClientInput): Promise<ClientRecord> {
    return this.request('/clients', { method: 'POST', body: JSON.stringify(input) }, clientSchema);
  }

  async updateClient(id: string, input: Partial<CreateClientInput>): Promise<ClientRecord> {
    return this.request(
      `/clients/${id}`,
      { method: 'PUT', body: JSON.stringify(input) },
      clientSchema,
    );
  }

  async createInvoice(input: CreateInvoiceInput): Promise<InvoiceRecord> {
    return this.request(
      '/invoices',
      { method: 'POST', body: JSON.stringify(input) },
      invoiceSchema,
    );
  }

  async emailInvoice(hashId: string): Promise<void> {
    await this.request(
      '/invoices/bulk',
      {
        method: 'POST',
        body: JSON.stringify({ action: 'email', ids: [hashId], email_type: 'invoice' }),
      },
      z.unknown(),
    );
  }

  async getInvoice(hashId: string): Promise<InvoiceRecord> {
    return this.request(`/invoices/${hashId}`, { method: 'GET' }, invoiceSchema);
  }
}

export class InvoiceNinjaError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
  ) {
    super(`Invoice Ninja API ${status}: ${body.slice(0, 200)}`);
    this.name = 'InvoiceNinjaError';
  }
}

// --- Schemas ----------------------------------------------------------------
export const createClientInputSchema = z.object({
  name: z.string(),
  contacts: z
    .array(
      z.object({
        first_name: z.string().optional(),
        last_name: z.string().optional(),
        email: z.string().email(),
        phone: z.string().optional(),
        is_primary: z.boolean().optional(),
      }),
    )
    .min(1),
  address1: z.string().optional(),
  city: z.string().optional(),
  country_id: z.string().optional(),
});
export type CreateClientInput = z.infer<typeof createClientInputSchema>;

export const clientSchema = z.object({
  data: z.object({
    id: z.string(), // HASHED id
    name: z.string(),
  }),
});
export type ClientRecord = z.infer<typeof clientSchema>;

export const invoiceLineItemSchema = z.object({
  product_key: z.string(),
  notes: z.string(),
  cost: z.number(),
  quantity: z.number(),
});
export type InvoiceLineItem = z.infer<typeof invoiceLineItemSchema>;

export const createInvoiceInputSchema = z.object({
  client_id: z.string(), // HASHED id
  line_items: z.array(invoiceLineItemSchema),
  po_number: z.string().optional(), // we stuff our BillingCycle.id here for dedup
  terms: z.string().optional(),
  footer: z.string().optional(),
});
export type CreateInvoiceInput = z.infer<typeof createInvoiceInputSchema>;

export const invoiceSchema = z.object({
  data: z.object({
    id: z.string(),
    number: z.string(),
    status_id: z.string(),
    amount: z.number(),
    balance: z.number(),
    invitations: z.array(z.object({ link: z.string().url().optional() })).optional(),
  }),
});
export type InvoiceRecord = z.infer<typeof invoiceSchema>;

export const invoiceNinja = new InvoiceNinjaClient();
