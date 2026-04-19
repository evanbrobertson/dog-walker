/**
 * Typed Cal.com v2 API client.
 *
 * Critical: Cal.com v1 was shut down in April 2026. Only v2 works, and every v2 request
 * MUST include `cal-api-version: 2024-08-13` — without it, the API silently returns
 * an older response schema.
 *
 * Auth: Bearer API key (cal_live_...). Never expose to the client bundle.
 *
 * This client is intentionally minimal — each domain use-case goes through a typed wrapper
 * that posts to Cal and returns a validated shape. We do NOT try to model the whole Cal API.
 */
import 'server-only';
import { z } from 'zod';

import { env } from '@/lib/env';

const CAL_API_VERSION = '2024-08-13';

export class CalClient {
  constructor(
    private readonly baseUrl: string = env.CAL_API_URL ?? 'https://api.cal.com/v2',
    private readonly apiKey: string | undefined = env.CAL_API_KEY,
  ) {}

  private async request<T>(path: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
    if (!this.apiKey) {
      throw new Error('CAL_API_KEY is not configured. Set it in .env or infra/.env.');
    }
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${this.apiKey}`);
    headers.set('cal-api-version', CAL_API_VERSION);
    headers.set('content-type', 'application/json');

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      // Cal is a network dependency — don't let Next.js cache these.
      cache: 'no-store',
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new CalApiError(res.status, text || res.statusText);
    }

    const body = (await res.json()) as unknown;
    return schema.parse(body);
  }

  // --- Bookings -----------------------------------------------------------
  async createBooking(input: CreateBookingInput): Promise<CreatedBooking> {
    return this.request(
      '/bookings',
      { method: 'POST', body: JSON.stringify(input) },
      createdBookingSchema,
    );
  }

  async cancelBooking(uid: string, reason?: string): Promise<void> {
    await this.request(
      `/bookings/${encodeURIComponent(uid)}/cancel`,
      { method: 'POST', body: JSON.stringify({ cancellationReason: reason }) },
      z.unknown(),
    );
  }

  async rescheduleBooking(uid: string, newStart: string): Promise<CreatedBooking> {
    return this.request(
      `/bookings/${encodeURIComponent(uid)}/reschedule`,
      { method: 'POST', body: JSON.stringify({ rescheduledBy: 'system', start: newStart }) },
      createdBookingSchema,
    );
  }

  async confirmBooking(uid: string): Promise<void> {
    await this.request(
      `/bookings/${encodeURIComponent(uid)}/confirm`,
      { method: 'POST', body: JSON.stringify({}) },
      z.unknown(),
    );
  }

  // --- Event types --------------------------------------------------------
  async upsertEventType(input: EventTypeInput): Promise<EventType> {
    const path = input.id ? `/event-types/${input.id}` : '/event-types';
    const method = input.id ? 'PATCH' : 'POST';
    return this.request(path, { method, body: JSON.stringify(input) }, eventTypeSchema);
  }

  // --- Availability / slots ----------------------------------------------
  async getSlots(params: SlotsQuery): Promise<SlotsResponse> {
    const qs = new URLSearchParams({
      startTime: params.startTime,
      endTime: params.endTime,
      eventTypeId: String(params.eventTypeId),
    });
    return this.request(`/slots?${qs}`, { method: 'GET' }, slotsResponseSchema);
  }
}

export class CalApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
  ) {
    super(`Cal API ${status}: ${body.slice(0, 200)}`);
    this.name = 'CalApiError';
  }
}

// --- Schemas ---------------------------------------------------------------
export const createBookingInputSchema = z.object({
  eventTypeId: z.number().int(),
  start: z.string().datetime(),
  attendee: z.object({
    name: z.string(),
    email: z.string().email(),
    timeZone: z.string().default('America/Toronto'),
    language: z.string().default('en'),
  }),
  metadata: z.record(z.string()).optional(),
});
export type CreateBookingInput = z.infer<typeof createBookingInputSchema>;

export const createdBookingSchema = z.object({
  status: z.string(),
  data: z.object({
    uid: z.string(),
    id: z.number().int(),
    status: z.string(),
    start: z.string(),
    end: z.string(),
  }),
});
export type CreatedBooking = z.infer<typeof createdBookingSchema>;

export const eventTypeInputSchema = z.object({
  id: z.number().int().optional(),
  title: z.string(),
  slug: z.string(),
  lengthInMinutes: z.number().int(),
  description: z.string().optional(),
  requiresConfirmation: z.boolean().default(true),
});
export type EventTypeInput = z.infer<typeof eventTypeInputSchema>;

export const eventTypeSchema = z.object({
  status: z.string(),
  data: z.object({
    id: z.number().int(),
    slug: z.string(),
    lengthInMinutes: z.number().int(),
  }),
});
export type EventType = z.infer<typeof eventTypeSchema>;

export const slotsQuerySchema = z.object({
  startTime: z.string(),
  endTime: z.string(),
  eventTypeId: z.number().int(),
});
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;

export const slotsResponseSchema = z.object({
  status: z.string(),
  data: z.record(z.array(z.object({ start: z.string() }))),
});
export type SlotsResponse = z.infer<typeof slotsResponseSchema>;

export const calClient = new CalClient();
