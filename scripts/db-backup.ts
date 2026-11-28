/**
 * `pnpm db:backup`: dump the database (app data and accounts) and upload it to the private
 * backup bucket, keeping the newest 14 (SPEC M10: nightly backup to R2 until Supabase's paid
 * backups). Runs nightly from GitHub Actions in production (.github/workflows/backup.yml) and
 * by hand locally.
 *
 * Uses `pg_dump` if it's installed (CI), else the one inside the local Supabase container.
 * Never prints the database URL or credentials.
 */
import { spawnSync } from "node:child_process";
import { backupKey, backupStore, expiredBackups } from "./lib/backup-store";
import { loadLocalEnv } from "./lib/local-db";

loadLocalEnv();
const KEEP = 14;
const SCHEMAS = ["public", "auth", "drizzle"];
const LOCAL_CONTAINER = "supabase_db_lifesleftovers";

function dump(): Uint8Array {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");
  const args = [
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    ...SCHEMAS.map((s) => `--schema=${s}`),
  ];
  const host = new URL(url).hostname;
  const local = host === "127.0.0.1" || host === "localhost";
  const hasPgDump = spawnSync("pg_dump", ["--version"], { stdio: "ignore" }).status === 0;
  const result =
    local && !hasPgDump
      ? spawnSync(
          "docker",
          ["exec", LOCAL_CONTAINER, "pg_dump", "-U", "postgres", "-d", "postgres", ...args],
          {
            maxBuffer: 2 * 1024 ** 3,
          },
        )
      : spawnSync("pg_dump", [...args, `--dbname=${url}`], { maxBuffer: 2 * 1024 ** 3 });
  if (result.status !== 0) {
    throw new Error(
      `pg_dump failed: ${result.stderr?.toString().split("\n")[0] ?? "unknown error"}`,
    );
  }
  return new Uint8Array(result.stdout);
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.info("No DATABASE_URL: nothing to back up (set the backup secrets to turn this on).");
    return;
  }
  const store = backupStore();
  const data = dump();
  const key = backupKey();
  await store.put(key, data);
  console.info(`Backed up ${(data.length / 1024 / 1024).toFixed(1)} MB to ${key}`);
  const old = expiredBackups(await store.list("db/"), KEEP);
  for (const k of old) await store.remove(k);
  if (old.length) console.info(`Removed ${old.length} old backup(s); keeping the newest ${KEEP}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
