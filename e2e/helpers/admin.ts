import { existsSync } from "node:fs";
import { expect } from "@playwright/test";
import postgres from "postgres";
import { assertLocalDatabaseUrl } from "../../scripts/lib/local-db";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";

function db() {
  return postgres(assertLocalDatabaseUrl(process.env.DATABASE_URL), { prepare: false, max: 1 });
}

/** What `pnpm admin:grant` does, for a test account. */
export async function makeAdmin(email: string): Promise<void> {
  const sql = db();
  try {
    await sql`
      update public.users u set role = 'admin' from auth.users a
      where a.id = u.id and a.email = ${email}`;
  } finally {
    await sql.end();
  }
}

/** Run a statement against the local test database (setup the UI can't do quickly). */
export async function withDb<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = db();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/** Wait for an email to `to` whose subject contains `subject`; returns its subject. */
export async function waitForEmail(to: string, subject: string): Promise<string> {
  let found = "";
  await expect
    .poll(
      async () => {
        const res = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`,
        );
        const body = (await res.json()) as { messages?: Array<{ Subject: string }> };
        found = body.messages?.[0]?.Subject ?? "";
        return found;
      },
      { timeout: 45_000, message: `an email to ${to} about "${subject}"` },
    )
    .not.toBe("");
  return found;
}
