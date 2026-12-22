/**
 * Shared pieces of the two Boxed In scripts (`boxed-in-load.ts`, `boxed-in-handover.ts`): building
 * and serving the static site, starting the relay, small statistics and output helpers, and a
 * registry that makes sure every child process, server and browser is closed on exit or failure.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer as createHttpServer, type Server } from "node:http";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const scriptsDir = fileURLToPath(new URL(".", import.meta.url));
export const relayDir = resolve(scriptsDir, "..");
export const repoRoot = resolve(relayDir, "../..");

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

// -- cleanup -----------------------------------------------------------------------

const cleanups: (() => void | Promise<void>)[] = [];
let cleaned = false;

/** Registers something to close on exit (also on failure and on Ctrl-C). Run in reverse order. */
export function onCleanup(fn: () => void | Promise<void>): void {
  cleanups.push(fn);
}

export async function runCleanups(): Promise<void> {
  if (cleaned) return;
  cleaned = true;
  for (const fn of cleanups.reverse()) {
    try {
      await fn();
    } catch {
      // keep closing the rest
    }
  }
}

/** Runs `main`, always cleans up, and exits non-zero when it throws or returns false. */
export function runMain(main: () => Promise<boolean>): void {
  const stop = (signal: string) => {
    console.error(`\n${signal}: closing everything`);
    void runCleanups().then(() => process.exit(130));
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
  main().then(
    async (ok) => {
      await runCleanups();
      process.exit(ok ? 0 : 1);
    },
    async (error) => {
      console.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
      await runCleanups();
      process.exit(1);
    },
  );
}

// -- statistics and output ---------------------------------------------------------

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] as number;
}

export const max = (values: readonly number[]): number =>
  values.length === 0 ? Number.NaN : values.reduce((a, b) => (b > a ? b : a), values[0] as number);

export const fmt = (value: number, digits = 1): string =>
  Number.isFinite(value) ? value.toFixed(digits) : "n/a";

export const kb = (bytes: number): string => `${fmt(bytes / 1000, 1)} kB`;

export function printTable(title: string, rows: [string, string][]): void {
  console.log(`\n${title}`);
  const width = Math.max(...rows.map(([name]) => name.length));
  for (const [name, value] of rows) console.log(`  ${name.padEnd(width)}  ${value}`);
}

export interface Gate {
  name: string;
  ok: boolean;
  detail: string;
}

export function printGates(gates: Gate[]): boolean {
  console.log("\nGates");
  for (const g of gates) console.log(`  ${g.ok ? "PASS" : "FAIL"}  ${g.name}: ${g.detail}`);
  return gates.every((g) => g.ok);
}

export function argValue(name: string): string | undefined {
  const flag = `--${name}`;
  const args = process.argv.slice(2);
  const at = args.findIndex((a) => a === flag || a.startsWith(`${flag}=`));
  if (at < 0) return undefined;
  const arg = args[at] as string;
  return arg.includes("=") ? arg.slice(flag.length + 1) : (args[at + 1] ?? "");
}
export const hasFlag = (name: string): boolean => process.argv.slice(2).includes(`--${name}`);

// -- ports and files ---------------------------------------------------------------

export function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createNetServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => done(port));
    });
  });
}

export function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  onCleanup(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// -- the site ----------------------------------------------------------------------

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".opus": "audio/ogg",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".map": "application/json",
};

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(path));
    else out.push(path);
  }
  return out;
}

/** True when the static export in `dir` has `needle` baked into one of its scripts. */
function exportHas(dir: string, needle: string): boolean {
  const chunks = join(dir, "_next", "static");
  if (!existsSync(chunks)) return false;
  return filesUnder(chunks)
    .filter((f) => f.endsWith(".js"))
    .some((f) => readFileSync(f, "utf8").includes(needle));
}

/**
 * Builds the site once with the relay URL baked in (`NEXT_PUBLIC_RELAY_URL`), and copies the
 * static export to a temp folder so that another build in the repo cannot change it under us.
 * `skip`: reuse `apps/web/out` as it is, but only if it already points at `relayUrl`.
 */
export async function buildSite(relayUrl: string, skip: boolean): Promise<string> {
  const out = join(repoRoot, "apps", "web", "out");
  if (skip) {
    if (!exportHas(out, relayUrl)) {
      throw new Error(
        `--skip-build: ${out} was not built for ${relayUrl}; build it without --skip-build`,
      );
    }
  } else {
    console.log(`building the site for ${relayUrl} (npm run build -w @games/web) ...`);
    await new Promise<void>((done, fail) => {
      const child = spawn("npm", ["run", "build", "-w", "@games/web"], {
        cwd: repoRoot,
        env: { ...process.env, NEXT_PUBLIC_RELAY_URL: relayUrl },
        stdio: ["ignore", "pipe", "pipe"],
      });
      onCleanup(() => void child.kill("SIGKILL"));
      let tail = "";
      const keep = (chunk: Buffer) => {
        tail = (tail + chunk.toString()).slice(-4000);
      };
      child.stdout.on("data", keep);
      child.stderr.on("data", keep);
      child.once("exit", (code) =>
        code === 0 ? done() : fail(new Error(`site build failed (exit ${code}):\n${tail}`)),
      );
    });
    if (!exportHas(out, relayUrl)) {
      throw new Error(
        "the build finished but the relay URL is not in it (NEXT_PUBLIC_RELAY_URL ignored?)",
      );
    }
  }
  const copy = tempDir("boxed-in-site-");
  cpSync(out, copy, { recursive: true });
  return copy;
}

/** A tiny static file server for the export (directory index, trailing slashes). */
export async function serveStatic(root: string): Promise<{ url: string; server: Server }> {
  const base = resolve(root);
  const server = createHttpServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
    let file = resolve(join(base, normalize(path)));
    if (file !== base && !file.startsWith(base + sep)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && !extname(file) && existsSync(join(file, "index.html"))) {
      file = join(file, "index.html");
    }
    if (!existsSync(file) || extname(file) === "") {
      const notFound = join(base, "404.html");
      res.writeHead(404, { "content-type": MIME[".html"] as string });
      res.end(existsSync(notFound) ? readFileSync(notFound) : "not found");
      return;
    }
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  onCleanup(
    () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  );
  return { url: `http://127.0.0.1:${port}`, server };
}

// -- the relay as a child process ----------------------------------------------------

export interface RelayChild {
  port: number;
  url: string;
  proc: ChildProcess;
  stateFile: string;
  /** Every line the relay wrote to stderr, plus stdout lines that are not loop readings. */
  errors: string[];
  /** Event-loop readings, once a second: wall ms and the worst delay in that second. */
  loop: { t: number; max: number; p99: number }[];
  healthz(): Promise<Healthz | null>;
}

export interface Healthz {
  rooms?: number;
  snapshot: {
    savedAt: number;
    bytes: number;
    serializeMs: number;
    maxBlockMs: number;
    writeMs: number;
    rooms: number;
  } | null;
}

export async function startRelayChild(options: {
  port: number;
  stateFile: string;
  snapshotMs: number;
  /** The `ALLOWED_GAMES` of the relay. Default "boxed-in". */
  allowedGames?: string;
}): Promise<RelayChild> {
  const env = {
    ...process.env,
    PORT: String(options.port),
    HOST: "127.0.0.1",
    ALLOWED_GAMES: options.allowedGames ?? "boxed-in",
    MAX_CONN_PER_IP: "256",
    STATE_FILE: options.stateFile,
    SNAPSHOT_INTERVAL_MS: String(options.snapshotMs),
  };
  const proc = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      "--import",
      join(scriptsDir, "relay-loop-monitor.mjs"),
      join(relayDir, "src", "main.ts"),
    ],
    { cwd: relayDir, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  onCleanup(
    () =>
      new Promise<void>((done) => {
        if (proc.exitCode !== null || proc.signalCode !== null) return done();
        const timer = setTimeout(() => proc.kill("SIGKILL"), 3000);
        proc.once("exit", () => {
          clearTimeout(timer);
          done();
        });
        proc.kill("SIGTERM");
      }),
  );
  const relay: RelayChild = {
    port: options.port,
    url: `ws://127.0.0.1:${options.port}/ws`,
    proc,
    stateFile: options.stateFile,
    errors: [],
    loop: [],
    async healthz() {
      try {
        const res = await fetch(`http://127.0.0.1:${options.port}/healthz`);
        return (await res.json()) as Healthz;
      } catch {
        return null;
      }
    },
  };
  let pending = "";
  const lines = (chunk: Buffer, isErr: boolean) => {
    pending += chunk.toString();
    const parts = pending.split("\n");
    pending = parts.pop() ?? "";
    for (const line of parts) {
      if (line.startsWith("RELAY_LOOP ")) {
        relay.loop.push(JSON.parse(line.slice("RELAY_LOOP ".length)));
      } else if (isErr || /error|failed|dropped/i.test(line)) relay.errors.push(line);
    }
  };
  proc.stdout?.on("data", (c: Buffer) => lines(c, false));
  proc.stderr?.on("data", (c: Buffer) => lines(c, true));
  proc.once("exit", (code, signal) => {
    if (!cleaned) relay.errors.push(`relay exited early (code ${code}, signal ${signal})`);
  });
  // Ready when /healthz answers.
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (await relay.healthz()) return relay;
    if (proc.exitCode !== null) break;
    await sleep(100);
  }
  throw new Error(`the relay did not start:\n${relay.errors.join("\n")}`);
}
