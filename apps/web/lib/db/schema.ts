import { sql } from 'drizzle-orm';
/**
 * Drizzle schema. Mirrors the SQL in `supabase/migrations/0002_schema.sql`.
 *
 * We author SQL migrations by hand (keeps RLS/grants/triggers first-class), and keep this
 * TypeScript schema in lockstep so server code gets type-safe queries.
 *
 * If the two ever drift, the SQL is authoritative — regenerate types with `drizzle-kit introspect`.
 */
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

// Supabase ships these schemas; we reference `auth.users(id)` via FK typing only.
const auth = pgSchema('auth');
export const authUsers = auth.table('users', {
  id: uuid('id').primaryKey(),
});

export const serviceTypes = pgTable('service_types', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  defaultPriceCents: integer('default_price_cents').notNull(),
  calEventTypeId: text('cal_event_type_id'),
  description: text('description'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const households = pgTable('households', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  name: text('name').notNull(),
  address: text('address'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  accessNotes: text('access_notes'),
  vetName: text('vet_name'),
  vetPhone: text('vet_phone'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const humans = pgTable(
  'humans',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    authUserId: uuid('auth_user_id').unique(),
    name: text('name').notNull(),
    email: text('email'),
    phone: text('phone'),
    isPrimaryBillingContact: boolean('is_primary_billing_contact').notNull().default(false),
    invoiceNinjaClientId: text('invoice_ninja_client_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byAuthUser: index('humans_auth_user_idx').on(t.authUserId),
  }),
);

export const pets = pgTable(
  'pets',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    photoUrl: text('photo_url'),
    species: text('species').notNull().default('dog'),
    breed: text('breed'),
    weightLbs: numeric('weight_lbs', { precision: 5, scale: 2 }),
    birthDate: date('birth_date'),
    sex: text('sex'),
    temperamentNotes: text('temperament_notes'),
    medicalNotes: text('medical_notes'),
    walkPreferences: text('walk_preferences'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byHousehold: index('pets_household_idx').on(t.householdId),
    speciesCheck: check('pets_species_check', sql`${t.species} in ('dog','cat','other')`),
    sexCheck: check(
      'pets_sex_check',
      sql`${t.sex} in ('male','female','unknown') or ${t.sex} is null`,
    ),
  }),
);

export const standingOrders = pgTable('standing_orders', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  householdId: uuid('household_id')
    .notNull()
    .references(() => households.id, { onDelete: 'cascade' }),
  serviceTypeId: uuid('service_type_id')
    .notNull()
    .references(() => serviceTypes.id),
  recurrence: jsonb('recurrence').$type<{ days: string[]; time: string }>().notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date'),
  priceCents: integer('price_cents').notNull(),
  status: text('status').notNull().default('active'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const standingOrderPets = pgTable(
  'standing_order_pets',
  {
    standingOrderId: uuid('standing_order_id')
      .notNull()
      .references(() => standingOrders.id, { onDelete: 'cascade' }),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
  },
  (t) => ({ pk: primaryKey({ columns: [t.standingOrderId, t.petId] }) }),
);

export const standingOrderExceptions = pgTable(
  'standing_order_exceptions',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    standingOrderId: uuid('standing_order_id')
      .notNull()
      .references(() => standingOrders.id, { onDelete: 'cascade' }),
    exceptionDate: date('exception_date').notNull(),
    type: text('type').notNull(),
    newDatetime: timestamp('new_datetime', { withTimezone: true }),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniqueDay: unique('standing_order_exceptions_order_date_key').on(
      t.standingOrderId,
      t.exceptionDate,
    ),
  }),
);

export const billingCycles = pgTable(
  'billing_cycles',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    invoiceNinjaInvoiceId: text('invoice_ninja_invoice_id'),
    status: text('status').notNull().default('draft'),
    totalCents: integer('total_cents').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => ({
    householdPeriodUnique: unique('billing_cycles_household_period_key').on(
      t.householdId,
      t.periodStart,
    ),
  }),
);

export const walks = pgTable(
  'walks',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    standingOrderId: uuid('standing_order_id').references(() => standingOrders.id, {
      onDelete: 'set null',
    }),
    serviceTypeId: uuid('service_type_id')
      .notNull()
      .references(() => serviceTypes.id),
    billingCycleId: uuid('billing_cycle_id').references(() => billingCycles.id, {
      onDelete: 'set null',
    }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    status: text('status').notNull().default('scheduled'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    calBookingId: text('cal_booking_id'),
    priceCents: integer('price_cents').notNull(),
    syncedAt: timestamp('synced_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byHousehold: index('walks_household_idx').on(t.householdId),
    byScheduled: index('walks_scheduled_at_idx').on(t.scheduledAt),
    standingOrderScheduledUnique: unique('walks_standing_order_scheduled_key').on(
      t.standingOrderId,
      t.scheduledAt,
    ),
  }),
);

export const walkPets = pgTable(
  'walk_pets',
  {
    walkId: uuid('walk_id')
      .notNull()
      .references(() => walks.id, { onDelete: 'cascade' }),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
  },
  (t) => ({ pk: primaryKey({ columns: [t.walkId, t.petId] }) }),
);

export const visitReports = pgTable('visit_reports', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  walkId: uuid('walk_id')
    .notNull()
    .unique()
    .references(() => walks.id, { onDelete: 'cascade' }),
  photoUrls: text('photo_urls').array().notNull().default(sql`'{}'::text[]`),
  routePolyline: text('route_polyline'),
  flags: jsonb('flags').$type<Record<string, boolean>>().notNull().default({}),
  note: text('note'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  readByOwnerAt: timestamp('read_by_owner_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  authUserId: uuid('auth_user_id').notNull(),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
});

// Outbox & inbox (internal infra — only accessed via service role).
const appSchema = pgSchema('app');

export const outboxEvents = appSchema.table('outbox_events', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  aggregateType: text('aggregate_type').notNull(),
  aggregateId: uuid('aggregate_id').notNull(),
  op: text('op').notNull(),
  payload: jsonb('payload').notNull(),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const webhookEvents = appSchema.table(
  'webhook_events',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    provider: text('provider').notNull(),
    providerEventId: text('provider_event_id').notNull(),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').notNull(),
    signatureValid: boolean('signature_valid').notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    processingError: text('processing_error'),
  },
  (t) => ({
    providerEventUnique: unique('webhook_events_provider_event_key').on(
      t.provider,
      t.providerEventId,
    ),
  }),
);

export type Household = typeof households.$inferSelect;
export type NewHousehold = typeof households.$inferInsert;
export type Pet = typeof pets.$inferSelect;
export type Walk = typeof walks.$inferSelect;
export type VisitReport = typeof visitReports.$inferSelect;
export type ServiceType = typeof serviceTypes.$inferSelect;
export type StandingOrder = typeof standingOrders.$inferSelect;
export type BillingCycle = typeof billingCycles.$inferSelect;
export type Human = typeof humans.$inferSelect;
export type PushSubscription = typeof pushSubscriptions.$inferSelect;
