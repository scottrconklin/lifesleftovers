/**
 * `pnpm db:restore-check`: prove the newest backup restores. Downloads it from the backup bucket,
 * restores it into a throwaway database in the local Supabase Postgres, counts the main tables,
 * then drops the throwaway database. Local only (it never touches the database you back up).
 *
 * To check a production backup: point S3_* and BACKUP_BUCKET at R2 for one run.
 */
import { spawnSync } from "node:child_process";
import { backupStore, withoutHostedOnlySettings } from "./lib/backup-store";
import { loadLocalEnv } from "./lib/local-db";

loadLocalEnv();
const CONTAINER = "supabase_db_lifesleftovers";
const SCRATCH = "restore_check";
const TABLES = [
  "auth.users",
  "public.users",
  "public.listings",
  "public.auctions",
  "public.orders",
];

const firstLines = (stderr: Buffer) => stderr.toString().split("\n").slice(0, 3).join(" ");

function psql(db: string, sql: string): string {
  const r = spawnSync("docker", [
    "exec",
    CONTAINER,
    "psql",
    "-U",
    "postgres",
    "-d",
    db,
    "-At",
    "-c",
    sql,
  ]);
  if (r.status !== 0) throw new Error(`psql: ${r.stderr.toString().split("\n")[0]}`);
  return r.stdout.toString().trim();
}

async function main() {
  const store = backupStore();
  const keys = await store.list("db/");
  const newest = keys.at(-1);
  if (!newest) throw new Error("No backups yet. Run `pnpm db:backup` first.");
  console.info(`Checking ${newest}…`);
  const data = await store.get(newest);

  psql("postgres", `drop database if exists ${SCRATCH}`);
  psql("postgres", `create database ${SCRATCH}`);
  try {
    // What Supabase provides around the dumped schemas: the extensions schema with PostGIS.
    psql(
      SCRATCH,
      "drop schema if exists public cascade; create schema if not exists extensions; create extension if not exists postgis schema extensions; create extension if not exists pgcrypto schema extensions;",
    );
    // Through SQL text, so settings only the hosted server knows can be left out first.
    const toSql = spawnSync(
      "docker",
      ["exec", "-i", CONTAINER, "pg_restore", "--no-owner", "--no-privileges", "-f", "-"],
      { input: data, maxBuffer: 512 * 1024 ** 2 },
    );
    if (toSql.status !== 0) throw new Error(`pg_restore failed: ${firstLines(toSql.stderr)}`);
    const restore = spawnSync(
      "docker",
      [
        "exec",
        "-i",
        CONTAINER,
        "psql",
        "-U",
        "postgres",
        "-d",
        SCRATCH,
        "-q",
        "-v",
        "ON_ERROR_STOP=1",
      ],
      {
        input: withoutHostedOnlySettings(toSql.stdout.toString()),
        stdio: ["pipe", "ignore", "pipe"],
        maxBuffer: 64 * 1024 ** 2,
      },
    );
    if (restore.status !== 0) throw new Error(`Restore failed: ${firstLines(restore.stderr)}`);
    for (const table of TABLES) {
      console.info(`  ${table}: ${psql(SCRATCH, `select count(*) from ${table}`)} rows`);
    }
    console.info("The backup restores.");
  } finally {
    psql("postgres", `drop database if exists ${SCRATCH}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
