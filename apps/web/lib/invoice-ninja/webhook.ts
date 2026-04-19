/**
 * Invoice Ninja webhook signature verification.
 *
 * Invoice Ninja's webhook signatures ARE not as standardized as Stripe or Cal. Most self-host
 * deployments use a shared-secret in the URL OR a custom header. We support both: check for
 * an `x-invoice-ninja-signature` header (HMAC-SHA256 of raw body) AND fall back to a URL
 * query-param secret.
 */
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '@/lib/env';

export function verifyInvoiceNinjaSignature(
  rawBody: string,
  signatureHeader: string | null,
  urlSecret: string | null,
): boolean {
  const configured = env.INVOICE_NINJA_WEBHOOK_SECRET;
  if (!configured) return false;

  if (signatureHeader) {
    const expected = createHmac('sha256', configured).update(rawBody).digest('hex');
    const received = signatureHeader.replace(/^sha256=/, '');
    if (expected.length === received.length) {
      try {
        return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'));
      } catch {
        return false;
      }
    }
    return false;
  }

  // Fallback: URL query-param secret (for deployments without HMAC).
  if (urlSecret) {
    return constantTimeEqual(urlSecret, configured);
  }

  return false;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
