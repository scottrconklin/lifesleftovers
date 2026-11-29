/**
 * `pnpm local` — everything for local testing, in one terminal:
 *
 *   1. makes sure Docker Desktop is running (starts it on Windows if it isn't),
 *   2. `pnpm db:start` (database, Auth, Mailpit, photo storage),
 *   3. the app reachable from a phone (`pnpm dev:phone`), the background jobs (`pnpm jobs:dev`)
 *      and, when .env.local has FAKE_CARDS=0, Stripe's webhook forwarding (`pnpm stripe:listen`).
 *
 * Each line is labeled [app], [jobs] or [stripe]. Ctrl+C stops all of them (the database keeps
 * running; `pnpm db:stop` stops it).
 *
 * Options: --built and --lan are passed to dev:phone; --no-phone runs plain `pnpm dev`
 * (http://localhost:3100) instead; --no-stripe skips the Stripe listener.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";

const args = process.argv.slice(2);
const phone = !args.includes("--no-phone");
const phoneFlags = args.filter((a) => a === "--built" || a === "--lan");

const COLORS = { app: "\x1b[36m", jobs: "\x1b[35m", stripe: "\x1b[33m", local: "\x1b[32m" };
const RESET = "\x1b[0m";
type Label = keyof typeof COLORS;

function say(label: Label, line: string) {
  console.log(`${COLORS[label]}[${label}]${RESET} ${line}`);
}

function quiet(commandLine: string): boolean {
  return spawnSync(commandLine, { shell: true, stdio: "ignore" }).status === 0;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Docker Desktop must be up before `db:start`; on Windows, start it and wait. */
async function ensureDocker() {
  if (quiet("docker info")) return;
  const desktop = "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe";
  if (process.platform !== "win32" || !existsSync(desktop)) {
    say("local", "Docker isn't running. Start Docker Desktop, then run `pnpm local` again.");
    process.exit(1);
  }
  say("local", "Starting Docker Desktop (this can take a minute)…");
  spawn(desktop, [], { detached: true, stdio: "ignore" }).unref();
  for (let waited = 0; waited < 180; waited += 3) {
    await sleep(3000);
    if (quiet("docker info")) return;
  }
  say("local", "Docker Desktop didn't come up within 3 minutes. Check it, then try again.");
  process.exit(1);
}

/** True when something already answers on this port (an old dev server or jobs window). */
function portInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

function fakeCardsOff(): boolean {
  if (!existsSync(".env.local")) return false;
  return /^FAKE_CARDS=0\s*$/m.test(readFileSync(".env.local", "utf8"));
}

const children: Array<{ label: Label; child: ChildProcess }> = [];
let stopping = false;

/** The jobs server logs routine JSON status lines; show only its warnings and errors. */
function routineJobsLine(line: string): boolean {
  if (!line.startsWith("{")) return false;
  try {
    const level = String((JSON.parse(line) as { level?: unknown }).level ?? "").toUpperCase();
    return level === "INFO" || level === "DEBUG";
  } catch {
    return false;
  }
}

/** Run a command with its output labeled, line by line. */
function run(label: Label, commandLine: string) {
  const child = spawn(commandLine, { shell: true, stdio: ["ignore", "pipe", "pipe"] });
  for (const stream of [child.stdout, child.stderr]) {
    let buffered = "";
    stream?.setEncoding("utf8");
    stream?.on("data", (chunk: string) => {
      buffered += chunk;
      const lines = buffered.split(/\r?\n/);
      buffered = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim() || (label === "jobs" && routineJobsLine(line))) continue;
        say(label, line);
      }
    });
  }
  child.on("exit", (code) => {
    if (!stopping) say(label, `stopped (exit ${code ?? "signal"}). The others keep running.`);
  });
  children.push({ label, child });
}

/** Stop every child and everything it started (Windows needs taskkill for the whole tree). */
function stopAll() {
  if (stopping) return;
  stopping = true;
  say("local", "Stopping… (the database keeps running; `pnpm db:stop` stops it)");
  for (const { child } of children) {
    if (child.exitCode !== null || !child.pid) continue;
    if (process.platform === "win32") {
      spawnSync(`taskkill /pid ${child.pid} /T /F`, { shell: true, stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(0), 500);
}

async function main() {
  const busy = [];
  if (await portInUse(3100)) busy.push("3100 (the app)");
  if (await portInUse(8288)) busy.push("8288 (the jobs server)");
  if (busy.length) {
    say(
      "local",
      `Something is already running on port ${busy.join(" and ")}. Close your other dev, phone ` +
        "or jobs terminals (Ctrl+C), then run `pnpm local` again.",
    );
    process.exit(1);
  }

  await ensureDocker();
  say("local", "Starting the database and local services…");
  const db = spawnSync("pnpm db:start", { shell: true, stdio: "inherit" });
  if (db.status !== 0) {
    say("local", "`pnpm db:start` failed; see above.");
    process.exit(db.status ?? 1);
  }

  process.on("SIGINT", stopAll);
  process.on("SIGTERM", stopAll);

  run("app", phone ? ["pnpm dev:phone", ...phoneFlags].join(" ") : "pnpm dev");
  run("jobs", "pnpm jobs:dev");
  if (args.includes("--no-stripe")) {
    say("local", "Skipping Stripe (--no-stripe).");
  } else if (!fakeCardsOff()) {
    say("local", "Fake cards are on (FAKE_CARDS=1), so Stripe forwarding isn't needed.");
  } else if (!quiet("stripe --version")) {
    say("local", "The Stripe CLI isn't installed, so webhooks won't arrive (see README).");
  } else {
    run("stripe", "pnpm stripe:listen");
  }
  say(
    "local",
    phone
      ? "Everything's starting. Watch the [app] lines for the phone address. Ctrl+C stops it all."
      : "Everything's starting: http://localhost:3100. Ctrl+C stops it all.",
  );
  say("local", "Jobs dashboard: http://localhost:8288 · Emails: http://localhost:54324");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  stopAll();
});
