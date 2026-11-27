import { sql } from "drizzle-orm";
import { check, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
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
