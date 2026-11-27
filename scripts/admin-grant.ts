/**
 * `pnpm admin:grant you@example.com` makes a member an admin; `--revoke` takes it away.
 * The member must have signed in once (so their account exists).
 *
 * Uses DATABASE_URL: .env.local locally. For the beta or live site, run it with that
 * environment's DATABASE_URL set in the shell. It prints the database host first, so you can
 * see which one you're changing.
 */
import postgres from "postgres";
import { loadLocalEnv } from "./lib/local-db";

loadLocalEnv();
const args = process.argv.slice(2);
const revoke = args.includes("--revoke");
const email = args
  .find((a) => !a.startsWith("--"))
  ?.trim()
  .toLowerCase();

async function main() {
  const url = process.env.DATABASE_URL;
  if (!email || !url) {
    console.error("Usage: pnpm admin:grant you@example.com [--revoke]   (needs DATABASE_URL)");
    process.exit(1);
  }
  console.info(`Database: ${new URL(url).host}`);
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    const rows = await sql<{ id: string }[]>`
      update public.users u set role = ${revoke ? "member" : "admin"}, updated_at = now()
      from auth.users a
      where a.id = u.id and lower(a.email) = ${email}
      returning u.id`;
    if (rows.length === 0) {
      console.error(`No member with that email. They need to sign in once first.`);
      process.exit(1);
    }
    console.info(revoke ? "Admin access removed." : "Done: they're an admin now.");
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
