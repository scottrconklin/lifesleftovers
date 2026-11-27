/**
 * Local env files, so a fresh clone works with no copying by hand. Used by `pnpm db:start`:
 *
 *   tsx scripts/local-env.ts prepare   before `supabase start`: create .env.local and supabase/.env
 *                                      from their committed examples if they're missing, and give
 *                                      .env.local its own ADDRESS_ENCRYPTION_KEY and VAPID keys
 *   tsx scripts/local-env.ts sync      after `supabase start`: fill the local Supabase API keys into
 *                                      .env.local from `supabase status`
 *
 * The secret key is the CLI's fixed local key, but it stays out of committed files because GitHub
 * secret scanning blocks it. Only the gitignored local files are ever written.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import webpush from "web-push";
import { getEnvValue, setEnvValues } from "./lib/env-file";

const FILES = [
  { local: ".env.local", example: ".env.example" },
  { local: "supabase/.env", example: "supabase/.env.example" },
];

function prepare() {
  for (const { local, example } of FILES) {
    if (existsSync(local)) continue;
    copyFileSync(example, local);
    console.info(`Created ${local} from ${example}`);
  }
  // Pickup addresses are encrypted; each machine (and each CI run) makes its own key.
  const text = readFileSync(".env.local", "utf8");
  if (!getEnvValue(text, "ADDRESS_ENCRYPTION_KEY")) {
    const key = randomBytes(32).toString("base64");
    writeFileSync(".env.local", setEnvValues(text, { ADDRESS_ENCRYPTION_KEY: key }));
    console.info("Added a local ADDRESS_ENCRYPTION_KEY to .env.local");
  }
  // Web push keys (VAPID), also per machine.
  const now = readFileSync(".env.local", "utf8");
  if (!getEnvValue(now, "VAPID_PRIVATE_KEY")) {
    const keys = webpush.generateVAPIDKeys();
    writeFileSync(
      ".env.local",
      setEnvValues(now, {
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: keys.publicKey,
        VAPID_PRIVATE_KEY: keys.privateKey,
      }),
    );
    console.info("Added local web push (VAPID) keys to .env.local");
  }
}

function sync() {
  const status = JSON.parse(
    execSync("pnpm exec supabase status -o json", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  ) as { API_URL?: string; PUBLISHABLE_KEY?: string; SECRET_KEY?: string };

  if (!status.API_URL || !status.PUBLISHABLE_KEY || !status.SECRET_KEY) {
    console.error("Couldn't read the local Supabase keys. Is Supabase running? (pnpm db:start)");
    process.exit(1);
  }

  const before = readFileSync(".env.local", "utf8");
  const after = setEnvValues(before, {
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: status.SECRET_KEY,
  });
  if (after === before) {
    console.info(".env.local already has the local Supabase keys");
    return;
  }
  writeFileSync(".env.local", after);
  console.info("Updated the local Supabase keys in .env.local");
}

const command = process.argv[2];
if (command === "prepare") prepare();
else if (command === "sync") sync();
else {
  console.error("Usage: tsx scripts/local-env.ts prepare|sync");
  process.exit(1);
}
