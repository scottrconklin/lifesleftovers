import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";

/**
 * One profile per Supabase Auth user. Sign-in identity (email, Google) lives in `auth.users`;
 * this table holds what the marketplace needs. Deleting the auth user deletes the profile.
 *
 * RLS is on with no policies: only the server (Drizzle, as the table owner) reads or writes it.
 */
/** Admins run the moderation queue and the admin screens (granted with `pnpm admin:grant`). */
export const userRole = pgEnum("user_role", ["member", "admin"]);

export const users = pgTable(
  "users",
  {
    id: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    /** Public name. Null until the user sets one (Google sign-ins get a default). */
    displayName: text(),
    /** 5-digit US zip; checked against metro areas in M2. */
    homeZip: text(),
    /** Verified phone in E.164 (+17135550123). One account per number. Never log it. */
    phoneE164: text("phone_e164").unique("users_phone_e164_unique"),
    phoneVerifiedAt: timestamp({ withTimezone: true }),
    /** Stripe Customer ("cus_…"), created when the member first saves a card. */
    stripeCustomerId: text().unique(),
    /** Stripe Connect Express account ("acct_…") for payouts, created at payout setup. */
    stripeAccountId: text().unique(),
    /** When Stripe said the account can receive payouts. Sale money is held until then. */
    payoutsEnabledAt: timestamp({ withTimezone: true }),
    role: userRole().notNull().default("member"),
    /**
     * Suspended by an admin: can sign in and finish existing orders, but can't bid, list, claim
     * or ask questions, and their live listings came off the wall (Decisions log, Nov 27).
     */
    suspendedAt: timestamp({ withTimezone: true }),
    /** Why, for admins only. */
    suspendedReason: text(),
    /** The first tagged link (UTM) that brought them, if any (SPEC "Measure where users come from"). */
    signupSource: jsonb().$type<{
      source: string;
      medium: string | null;
      campaign: string | null;
      content: string | null;
      landing: string;
    }>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("users_home_zip_format", sql`${t.homeZip} ~ '^[0-9]{5}$'`),
    check("users_phone_e164_format", sql`${t.phoneE164} ~ '^\\+[1-9][0-9]{7,14}$'`),
    check(
      "users_phone_verified_together",
      sql`(${t.phoneE164} is null) = (${t.phoneVerifiedAt} is null)`,
    ),
  ],
).enableRLS();

export type UserRow = typeof users.$inferSelect;

/**
 * Every admin action (suspend, remove a listing, refund, metro changes…): who did what to what,
 * and why. Never personal details beyond ids.
 */
export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid().primaryKey().defaultRandom(),
    adminId: uuid().references(() => users.id, { onDelete: "set null" }),
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: text().notNull(),
    note: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_actions_target_idx").on(t.targetType, t.targetId, t.createdAt)],
).enableRLS();

/**
 * Every notification sent (SPEC "Notifications": outbid, ending soon, won, paid, pickup reminder,
 * sold, payout sent). The dedupe key makes sending idempotent: a retried job finds the row and
 * sends nothing twice. The Alerts tab lists recent ones.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    /** Where tapping it goes (a path on the site). */
    url: text().notNull(),
    dedupeKey: text().notNull(),
    emailedAt: timestamp({ withTimezone: true }),
    pushedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("notifications_dedupe").on(t.dedupeKey),
    index("notifications_user_idx").on(t.userId, t.createdAt),
  ],
).enableRLS();

/** A browser or installed app that accepted web push. Removed when the push service says it's gone. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text().notNull().unique(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
).enableRLS();

/**
 * Per-member choices, per kind and channel. No row means on. Receipts (won, paid, sold, payout
 * sent) always email (Decisions log, Nov 27).
 */
export const notificationSettings = pgTable(
  "notification_settings",
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    email: boolean().notNull().default(true),
    push: boolean().notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind] })],
).enableRLS();

/**
 * Fixed-window counters for rate limits (SPEC "Rate-limit sign-in, bidding, messaging and
 * listing"). Keys name the action and a person or a hashed IP, never a raw IP or email. Old
 * windows are deleted by the notification sweep.
 */
export const rateLimitHits = pgTable(
  "rate_limit_hits",
  {
    key: text().notNull(),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
).enableRLS();
