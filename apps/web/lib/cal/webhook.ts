/**
 * Cal.com webhook signature verification. HMAC-SHA256 over the raw request body,
 * hex-encoded, compared to the `x-cal-signature-256` header.
 *
 * IMPORTANT: you MUST read the raw body BEFORE json-parsing. Once `request.json()` has
 * consumed the stream, the bytes are gone and the HMAC will never match.
 */
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '@/lib/env';

export function verifyCalSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!env.CAL_WEBHOOK_SECRET) {
    throw new Error('CAL_WEBHOOK_SECRET is not configured.');
  }
  if (!signatureHeader) return false;

  const expected = createHmac('sha256', env.CAL_WEBHOOK_SECRET).update(rawBody).digest('hex');
  const received = signatureHeader.replace(/^sha256=/, '');

  if (expected.length !== received.length) return false;
  try {
    return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'));
  } catch {
    return false;
  }
}
