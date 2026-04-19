/**
 * Zod-validated env. Fails fast at startup if required vars are missing.
 *
 *   import { env } from '@/lib/env';
 *
 * Anything prefixed NEXT_PUBLIC_ is safe to read from client components.
 * Everything else is server-only — importing this file from a Client Component
 * will fail type-checking (server-only fields throw at runtime in the browser).
 */
import 'server-only';
import { z } from 'zod';

const serverSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  // Database — direct Postgres URL (bypasses PostgREST for migrations + server queries)
  DATABASE_URL: z.string().url(),

  // Supabase — service role is SERVER-ONLY; never bundle to client
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  SUPABASE_JWT_SECRET: z.string().min(32),

  // Cal.diy
  CAL_API_URL: z.string().url().optional(),
  CAL_API_KEY: z.string().optional(),
  CAL_WEBHOOK_SECRET: z.string().optional(),

  // Invoice Ninja
  INVOICE_NINJA_BASE_URL: z.string().url().optional(),
  INVOICE_NINJA_API_TOKEN: z.string().optional(),
  INVOICE_NINJA_WEBHOOK_SECRET: z.string().optional(),

  // SMTP (for direct Resend/Postmark send when we bypass GoTrue)
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_ADMIN_EMAIL: z.string().email().default('hello@example.com'),
  SMTP_SENDER_NAME: z.string().default('Dog Walker'),

  // Web Push
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default('mailto:hello@example.com'),

  // Cron authentication
  CRON_SECRET: z.string().min(16),
});

const clientSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),
  NEXT_PUBLIC_MAPTILER_KEY: z.string().optional(),
});

const serverRaw = {
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET,
  CAL_API_URL: process.env.CAL_API_URL,
  CAL_API_KEY: process.env.CAL_API_KEY,
  CAL_WEBHOOK_SECRET: process.env.CAL_WEBHOOK_SECRET,
  INVOICE_NINJA_BASE_URL: process.env.INVOICE_NINJA_BASE_URL,
  INVOICE_NINJA_API_TOKEN: process.env.INVOICE_NINJA_API_TOKEN,
  INVOICE_NINJA_WEBHOOK_SECRET: process.env.INVOICE_NINJA_WEBHOOK_SECRET,
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  SMTP_ADMIN_EMAIL: process.env.SMTP_ADMIN_EMAIL,
  SMTP_SENDER_NAME: process.env.SMTP_SENDER_NAME,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT,
  CRON_SECRET: process.env.CRON_SECRET,
};

const parsedServer = serverSchema.safeParse(serverRaw);
if (!parsedServer.success) {
  console.error('❌ Invalid server environment:', parsedServer.error.flatten().fieldErrors);
  throw new Error('Invalid server environment. See console for details.');
}

export const env = parsedServer.data;
export const clientEnvSchema = clientSchema;
