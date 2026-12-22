/**
 * Boxed In 20-player load test (plan P2, goal G1). It starts the real relay as a child process
 * (with a state file), serves the built site, and runs one round:
 *
 *   - the HOST is a real headless Chromium tab running the shipped game page, on the real board;
 *   - 19 GUESTS are real `createRealtimeSession` clients in this process, joining through the relay
 *     and playing a busy scenario from a seeded generator (hop off, walk, pick up, fire, reload, melee);
 *   - after a warm-up there is a 30 s window tied to the host's tick numbers (900 ticks, 450
 *     snapshots), in which the gates below are checked.
 *
 *   npm run loadtest:boxed-in -w @games/relay
 *   npm run loadtest:boxed-in -w @games/relay -- --skip-build   # reuse apps/web/out if it was built for this relay port
 *
 * Options: --players N (default 20), --warmup-s S (default 8), --window-s S (default 30, must be
 * a multiple of 2/30 s: it is rounded to whole snapshots), --snapshot-ms MS (relay state file
 * interval, default 2000; production uses 5000), --relay-port P (default 6791, baked into the site),
 * --skip-build, --headed.
 *
 * Exits 0 only when every gate passes. All child processes, servers and browsers are closed on
 * exit, also on failure.
 */
import { statSync } from "node:fs";
import { join } from "node:path";
import { game } from "@games/boxed-in/game";
import { createRandom } from "@games/game";
import { packFrame, webSocketTransport } from "@games/net";
import { encode } from "@games/protocol";
import {
  createRealtimeSession,
  MAX_FULL_GAME_BYTES,
  MAX_SAVE_BYTES,
  type RealtimeStats,
} from "@games/realtime";
import { realtimeCommitMessage } from "@games/realtime/testing";
import { type Browser, chromium, type Page } from "playwright";
import {
  argValue,
  buildSite,
  fmt,
  type Gate,
  hasFlag,
  kb,
  max,
  onCleanup,
  percentile,
  printGates,
  printTable,
  runMain,
  serveStatic,
  sleep,
  startRelayChild,
  tempDir,
} from "./boxed-in-common";

const PLAYERS = Number(argValue("players") ?? 20);
const WARMUP_S = Number(argValue("warmup-s") ?? 8);
const WINDOW_S = Number(argValue("window-s") ?? 30);
const SNAPSHOT_MS = Number(argValue("snapshot-ms") ?? 2000);
/** Length of the guests' names (at most 32, the relay's limit). The host's is "Host" (the form allows 24). */
const NAME_LENGTH = Number(argValue("name-length") ?? 8);
const RELAY_PORT = Number(argValue("relay-port") ?? 6791);
const TICKS_PER_S = 30;
const WINDOW_TICKS = Math.round((WINDOW_S * TICKS_PER_S) / 2) * 2;
const MAX_MESSAGE_BYTES = 262_144;
const log = (line: string) => console.log(line);

// -- the largest allowed game ---------------------------------------------------------

/** 20 players with 32-character names, 200 bullets and 400 loot cards, encoded as the three big messages (commit and full game packed, as sent). */
async function largestGame(): Promise<Gate[]> {
  const names = Array.from(
    { length: 20 },
    (_, i) => `${"Player".padEnd(30, "x")}${String(i).padStart(2, "0")}`,
  );
  const ids = names.map((_, i) => `p${String(i).padStart(7, "0")}x`);
  const random = createRandom(7);
  const state = game.setup({
    players: ids.map((id, i) => ({ id, name: names[i] as string })),
    config: { map: "board" },
    random,
    round: 123456,
  });
  const f = (a: number, b: number) => Math.round((a + random.next() * (b - a)) * 1e4) / 1e4;
  state.players.forEach((p, seat) => {
    p.x = f(1, 200);
    p.y = f(1, 200);
    p.aim = f(-3, 3);
    p.hp = 99.9999;
    p.armour = 3;
    p.guns = [
      [seat % 5, 30],
      [(seat + 1) % 5, 30],
    ];
    p.melee = 6;
    p.bag = true;
    p.heals = 6;
    p.healAt = 99999;
    p.ammo = 150;
    p.reloadAt = 99999;
    p.nextFire = 99999;
    p.nextMelee = 99999;
    p.dealt = 9999.9999;
    p.gliding = false;
  });
  while (state.loot.length < 400) {
    const kind = state.loot.length % 13;
    state.loot.push(
      kind < 5
        ? [state.nextLoot++, kind, f(1, 200), f(1, 200), 30]
        : [state.nextLoot++, kind, f(1, 200), f(1, 200)],
    );
  }
  state.loot.length = 400;
  state.bullets = Array.from({ length: 200 }, (_, i) => [
    f(1, 200),
    f(1, 200),
    f(-3, 3),
    99999 + i,
    i % 5,
    i % 20,
  ]);
  const round = {
    f: 1 as const,
    round: 123456,
    tick: 999_999,
    rng: 4_000_000_000,
    seats: ids,
    game: state,
    batch: 99_999,
    acts: Object.fromEntries(
      ids.map((id, i) => [
        id,
        { n: 99_999 + i, ok: false, error: "That card is gone, or too far away to take" },
      ]),
    ),
  };
  // The real commit: the session envelope (names, owner, config, acks for all 20) around the round,
  // with the shared view body in `out` (what a save carries when the player list changed).
  // Both are measured as they go on the wire: packed (deflate, base64), like the net client sends them.
  const commit = encode(
    await packFrame(
      realtimeCommitMessage(game, round as never, {
        players: ids.map((id, i) => ({ id, name: names[i] as string })),
        config: { map: "board" },
        epoch: 99_999,
        seq: 9_999_999,
      }),
      false,
    ),
  );
  const full = encode(
    await packFrame(
      {
        t: "send",
        to: "all",
        ch: "reliable",
        d: { k: "f", e: 99_999, x: 1, s: round } as never,
      },
      true,
    ),
  );
  const events: [number, unknown][] = [];
  for (let i = 0; i < 20; i++) {
    events.push([
      999_999,
      {
        t: "inv",
        seat: i,
        inv: {
          guns: round.game.players[i]?.guns,
          slot: 1,
          melee: 6,
          bag: true,
          heals: 6,
          healAt: 99999,
          ammo: 150,
          armour: 3,
        },
      },
    ]);
    events.push([999_999, { t: "ko", seat: i, place: i + 1 }]);
    events.push([999_999, { t: "land", seat: i, x: 123.4567, y: 123.4567 }]);
    events.push([999_999, { t: "take", id: 99_999 + i, by: i }]);
    events.push([999_999, { t: "spawn", loot: [99_999 + i, 3, 123.45, 123.45, 24] }]);
  }
  for (let i = 0; i < 100; i++) events.push([999_999, { t: "take", id: 88_888 + i, by: -1 }]);
  const batch = encode({
    t: "send",
    to: "all",
    ch: "reliable",
    d: {
      k: "b",
      r: 123_456,
      e: 99_999,
      b: 99_999,
      ev: events,
      v: ids.map((p, i) => ({
        p,
        n: 99_999 + i,
        ok: false,
        m: "That card is gone, or too far away to take",
      })),
    } as never,
  });
  const scratch = game.createScratch(state, { tick: 1, seats: ids });
  const snapshot = encode({
    t: "send",
    to: "all",
    ch: "volatile",
    d: {
      k: "s",
      r: 123_456,
      e: 99_999,
      t: 999_999,
      a: ids.map(() => 99_999),
      d: game.snapshot(state, scratch),
    } as never,
  });
  const size = (s: string) => Buffer.byteLength(s);
  log(
    `largest game: commit ${size(commit)} B, event batch ${size(batch)} B (${events.length} events), full-game message ${size(full)} B, snapshot ${size(snapshot)} B`,
  );
  return [
    {
      name: "largest game: commit under 32,000",
      ok: size(commit) < MAX_SAVE_BYTES,
      detail: `${size(commit)} B`,
    },
    {
      name: "largest game: full-game message under 32,000",
      ok: size(full) < MAX_FULL_GAME_BYTES,
      detail: `${size(full)} B`,
    },
    {
      name: "largest game: event batch under 32,000",
      ok: size(batch) < MAX_FULL_GAME_BYTES,
      detail: `${size(batch)} B`,
    },
    {
      name: "largest game: every message under 262,144",
      ok: [commit, full, batch, snapshot].every((m) => size(m) < MAX_MESSAGE_BYTES),
      detail: `largest ${Math.max(size(commit), size(full), size(batch), size(snapshot))} B`,
    },
  ];
}

// -- the guests -----------------------------------------------------------------------

const wall = () => Date.now();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What one guest saw and sent on its socket. Times are `Date.now()`. */
class Wire {
  inBytes = 0;
  outBytes = 0;
  maxIn = 0;
  maxOut = 0;
  maxFullIn = 0;
  errors: string[] = [];
  closed = false;
  /** Snapshot tick -> arrival wall ms (first arrival). */
  ticks = new Map<number, number>();
  /** Snapshot tick -> cumulative bytes received when it arrived. */
  inAtTick = new Map<number, number>();
  /** Every message: arrival time and cumulative bytes in / out, for time-range sums. */
  tIn: number[] = [];
  cIn: number[] = [];
  tOut: number[] = [];
  cOut: number[] = [];

  onMessage(data: unknown): void {
    if (typeof data !== "string") return;
    const size = Buffer.byteLength(data);
    const at = wall();
    this.inBytes += size;
    this.maxIn = Math.max(this.maxIn, size);
    this.tIn.push(at);
    this.cIn.push(this.inBytes);
    let m: {
      t?: string;
      code?: string;
      message?: string;
      reason?: string;
      d?: { k?: string; t?: number };
    };
    try {
      m = JSON.parse(data);
    } catch {
      this.errors.push("unparseable message");
      return;
    }
    if (m.t === "error") this.errors.push(`error ${m.code}: ${m.message}`);
    else if (m.t === "bye") this.errors.push(`bye ${m.reason}`);
    else if (m.t === "msg" && m.d) {
      if (m.d.k === "s" && typeof m.d.t === "number" && !this.ticks.has(m.d.t)) {
        this.ticks.set(m.d.t, at);
        this.inAtTick.set(m.d.t, this.inBytes);
      } else if (m.d.k === "f") this.maxFullIn = Math.max(this.maxFullIn, size);
    }
  }

  onSend(data: string): void {
    const size = Buffer.byteLength(data);
    this.outBytes += size;
    this.maxOut = Math.max(this.maxOut, size);
    this.tOut.push(wall());
    this.cOut.push(this.outBytes);
  }
}

/** Cumulative bytes at `t` from time-ordered samples (the last sample at or before `t`). */
function cumulativeAt(times: number[], cum: number[], t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((times[mid] as number) <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? 0 : (cum[found] as number);
}

function socketClass(wire: Wire): typeof WebSocket {
  return class extends WebSocket {
    constructor(url: string | URL) {
      super(url);
      this.addEventListener("message", (event) => wire.onMessage(event.data));
      this.addEventListener("close", () => {
        wire.closed = true;
      });
      this.addEventListener("open", () => {
        wire.closed = false;
      });
    }
    override send(data: string): void {
      wire.onSend(data);
      super.send(data);
    }
  } as typeof WebSocket;
}

const NEUTRAL = { x: 0, y: 0, aim: 0, fire: false };

function makeBot(index: number, url: string) {
  const wire = new Wire();
  const rand = mulberry32(1000 + index);
  const session = createRealtimeSession(game, {
    transport: webSocketTransport(url, socketClass(wire)),
    stats: true,
    reconnect: { minMs: 200, maxMs: 2000 },
  });
  type Handle = ReturnType<typeof session.attach>;
  let handle: Handle | null = null;
  let roundSince = 0;
  const hopAt = 300 + rand() * 4000;
  let hopped = false;
  let target: { id: number; kind: number; x: number; y: number } | null = null;
  let retargetAt = 0;
  let lastPick = 0;
  let lastReload = 0;
  let lastMelee = 0;
  let fireUntil = 0;
  let fireAfter = 0;
  let wander: { x: number; y: number; until: number } | null = null;
  let lastPos = { x: 0, y: 0, at: 0 };
  let gunsTaken = 0;

  function think(now: number): void {
    const snap = session.getSnapshot();
    const view = snap.view;
    if (snap.phase !== "playing" || !view || view.seat === null || !view.game) {
      if (handle && snap.phase !== "playing") {
        handle.detach();
        handle = null;
      }
      return;
    }
    handle ??= session.attach();
    const frame = handle.frame();
    const row = frame.latest?.snapshot.p[view.seat];
    if (!row) return;
    if (roundSince === 0) roundSince = now;
    const t = now - roundSince;
    const [sx = 0, sy = 0, , hp = 0, , flags = 0, mag = 0, ammo = 0] = row;
    const pos = frame.predicted ?? { x: sx / 32, y: sy / 32 };
    if ((flags & 1) === 0 || !view.inputEnabled) {
      handle.setControls(NEUTRAL);
      return;
    }
    if (flags & 2) {
      handle.setControls(NEUTRAL);
      if (!hopped && t >= hopAt) {
        hopped = true;
        void handle.act({ type: "hopOff" });
      }
      return;
    }
    const gun = (flags >> 3) & 7;
    const loot = view.game.game.loot;
    // Pick something to walk to every couple of seconds, or when the old target is gone.
    if (!target || now >= retargetAt || !loot.some((l) => l[0] === target?.id)) {
      const wantGun = gun === 0 || gunsTaken < 2;
      const options = loot
        .filter((l) => (wantGun ? l[1] < 7 : l[1] >= 5))
        .map((l) => ({
          id: l[0],
          kind: l[1],
          x: l[2],
          y: l[3],
          d: Math.hypot(l[2] - pos.x, l[3] - pos.y),
        }))
        .sort((a, b) => a.d - b.d);
      const pick = options[Math.floor(rand() * Math.min(3, options.length))];
      target = pick ? { id: pick.id, kind: pick.kind, x: pick.x, y: pick.y } : null;
      retargetAt = now + 2500 + rand() * 2000;
    }
    // Stuck against a wall: walk somewhere else for a moment.
    if (now - lastPos.at > 1000) {
      if (Math.hypot(pos.x - lastPos.x, pos.y - lastPos.y) < 0.15) {
        const angle = rand() * Math.PI * 2;
        wander = { x: Math.cos(angle), y: Math.sin(angle), until: now + 800 };
      }
      lastPos = { x: pos.x, y: pos.y, at: now };
    }
    let mx = 0;
    let my = 0;
    if (wander && now < wander.until) {
      mx = wander.x;
      my = wander.y;
    } else if (target) {
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.7) {
        if (now - lastPick > 700) {
          lastPick = now;
          const kind = target.kind;
          const slot = kind < 5 ? gunsTaken % 2 : kind === 6 ? 2 : kind === 12 ? 3 : 0;
          if (kind < 5) gunsTaken++;
          void handle.act({ type: "pickUp", loot: target.id, slot: slot as 0 });
        }
      } else if (d > 0) {
        mx = dx / d;
        my = dy / d;
      }
    } else {
      mx = Math.cos(t / 900 + index);
      my = Math.sin(t / 900 + index);
    }
    // Weapons: bursts of fire while healthy, a reload when the magazine runs dry, a swing now and then.
    const healthy = hp >= 40;
    let aim = Math.atan2(my || 0.001, mx || 0.001) + (rand() - 0.5) * 0.6;
    if (healthy && gun > 0 && mag > 0 && !(flags & 4)) {
      if (now >= fireAfter && now >= fireUntil) {
        fireUntil = now + 600 + rand() * 900;
        fireAfter = fireUntil + 700 + rand() * 1300;
      }
    } else fireUntil = 0;
    const fire = now < fireUntil;
    if (gun > 0 && !(flags & 4) && ammo > 0 && mag <= 1 && now - lastReload > 2500) {
      lastReload = now;
      void handle.act({ type: "reload" });
    }
    if (healthy && now - lastMelee > 3500 + rand() * 1500) {
      lastMelee = now;
      void handle.act({ type: "melee" }, { x: pos.x, y: pos.y, aim });
    }
    if (!Number.isFinite(aim)) aim = 0;
    handle.setControls({ x: mx, y: my, aim, fire }, fire ? { x: pos.x, y: pos.y, aim } : undefined);
  }

  return { index, wire, session, think, stats: (): RealtimeStats | null => session.stats() };
}
type Bot = ReturnType<typeof makeBot>;

// -- the host page ----------------------------------------------------------------------

interface FrameLog {
  t: number;
  bytes: number;
  kind: string;
}

function kindOfFrame(payload: string): string {
  if (payload.startsWith('{"t":"commit"')) return "commit";
  if (payload.startsWith('{"t":"send"')) {
    const match = /"d":\{"k":"(\w+)"/.exec(payload);
    return match ? `send:${match[1]}` : "send";
  }
  const match = /^\{"t":"(\w+)"/.exec(payload);
  return match ? (match[1] as string) : "other";
}

async function openHost(browser: Browser, site: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript("globalThis.__RT_STATS__ = true;");
  const page = await context.newPage();
  const sent: FrameLog[] = [];
  const received: FrameLog[] = [];
  const hostErrors: string[] = [];
  const pageProblems: string[] = [];
  page.on("pageerror", (error) => pageProblems.push(`pageerror: ${error.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") pageProblems.push(`console.error: ${m.text()}`);
  });
  page.on("websocket", (ws) => {
    ws.on("framesent", ({ payload }) => {
      const text = typeof payload === "string" ? payload : payload.toString();
      sent.push({ t: wall(), bytes: Buffer.byteLength(text), kind: kindOfFrame(text) });
    });
    ws.on("framereceived", ({ payload }) => {
      const text = typeof payload === "string" ? payload : payload.toString();
      const kind = kindOfFrame(text);
      received.push({ t: wall(), bytes: Buffer.byteLength(text), kind });
      if (kind === "error" || kind === "bye") hostErrors.push(text.slice(0, 200));
    });
  });
  await page.goto(`${site}/boxed-in/`);
  await page.fill("#games-name", "Host");
  await page.getByRole("button", { name: "Create game" }).click();
  await page.locator(".plaque strong").waitFor({ timeout: 20_000 });
  const code = (await page.locator(".plaque strong").innerText()).trim();
  return { context, page, code, sent, received, hostErrors, pageProblems };
}

interface Poll {
  tick: number;
  saves: number;
  pauses: number;
  latencies: number;
}

const readPoll = async (page: Page): Promise<Poll | null> =>
  (await page.evaluate(
    `(() => { const s = globalThis.__rtStats; if (!s) return null; const last = s.snapshots[s.snapshots.length - 1]; return { tick: last ? last[0] : -1, saves: s.saves, pauses: s.pauses, latencies: s.saveLatencies.length }; })()`,
  )) as Poll | null;

// -- the run ------------------------------------------------------------------------------

async function main(): Promise<boolean> {
  const gates: Gate[] = [];
  gates.push(...(await largestGame()));

  const relayPort = RELAY_PORT;
  const relayWs = `ws://127.0.0.1:${relayPort}/ws`;
  const siteDir = await buildSite(relayWs, hasFlag("skip-build"));
  const site = await serveStatic(siteDir);
  const stateDir = tempDir("boxed-in-state-");
  const relay = await startRelayChild({
    port: relayPort,
    stateFile: join(stateDir, "state.json"),
    snapshotMs: SNAPSHOT_MS,
  });
  log(
    `relay on ${relay.url}, site on ${site.url}, state file ${relay.stateFile} every ${SNAPSHOT_MS} ms`,
  );

  const browser = await chromium.launch({ headless: !hasFlag("headed") });
  onCleanup(() => browser.close());
  const host = await openHost(browser, site.url);
  log(`host created room ${host.code}`);

  // Guests join and get ready.
  const bots: Bot[] = [];
  onCleanup(() => {
    for (const b of bots) b.session.destroy();
  });
  for (let i = 1; i < PLAYERS; i++) {
    const bot = makeBot(i, relay.url);
    bots.push(bot);
    const name = `Bot ${String(i).padStart(2, "0")}`.padEnd(NAME_LENGTH, "x");
    await bot.session.join(host.code, { name });
    await bot.session.setReady(true);
    await sleep(40);
  }
  await host.page.getByText("Everyone's ready").waitFor({ timeout: 20_000 });
  log(`${bots.length} guests ready; starting`);

  // One shared loop drives every guest's decisions (the runtime itself samples controls 30 a second).
  const driver = setInterval(() => {
    const now = performance.now();
    for (const b of bots) b.think(now);
  }, 66);
  onCleanup(() => clearInterval(driver));

  await host.page.getByRole("button", { name: /^Start$/ }).click();
  const started = Date.now();
  await host.page.waitForFunction(
    "globalThis.__rtStats && globalThis.__rtStats.snapshots.length > 10",
    undefined,
    { timeout: 30_000 },
  );
  const allSee = async (): Promise<boolean> =>
    bots.every((b) => b.session.getSnapshot().view?.game);
  for (let i = 0; i < 100 && !(await allSee()); i++) await sleep(100);
  if (!(await allSee())) throw new Error("not every guest got the round");
  log(`round running; warm-up ${WARMUP_S} s`);
  await sleep(WARMUP_S * 1000);

  // The window: from a snapshot tick a second ahead, 900 ticks long.
  const first = await readPoll(host.page);
  if (!first) throw new Error("no host stats");
  const T0 = Math.ceil((first.tick + TICKS_PER_S) / 2) * 2;
  const T1 = T0 + WINDOW_TICKS;
  log(`window: ticks ${T0}..${T1} (${WINDOW_TICKS} ticks, ${WINDOW_TICKS / 2} snapshots)`);
  const health: {
    t: number;
    savedAt: number;
    info: NonNullable<Awaited<ReturnType<typeof relay.healthz>>>["snapshot"];
  }[] = [];
  const mtimes: { t: number; mtime: number }[] = [];
  let atStart: Poll | null = null;
  let last: Poll | null = first;
  for (;;) {
    last = (await readPoll(host.page)) ?? last;
    if (!last) throw new Error("host stats vanished");
    if (!atStart && last.tick >= T0) atStart = last;
    const h = await relay.healthz();
    if (h?.snapshot) health.push({ t: wall(), savedAt: h.snapshot.savedAt, info: h.snapshot });
    try {
      mtimes.push({ t: wall(), mtime: statSync(relay.stateFile).mtimeMs });
    } catch {
      // no file yet
    }
    if (last.tick >= T1 + 2) break;
    if (Date.now() - started > (WARMUP_S + WINDOW_S + 90) * 1000)
      throw new Error("the window never completed (host stalled?)");
    await sleep(400);
  }

  // Late deliveries: wait a short while for every guest to hold every expected tick.
  const expected: number[] = [];
  for (let t = T0; t < T1; t += 2) expected.push(t);
  const missingOf = (b: Bot) => expected.filter((t) => !b.wire.ticks.has(t));
  for (let i = 0; i < 30 && bots.some((b) => missingOf(b).length > 0); i++) await sleep(100);

  // -- host figures
  const stats = (await host.page.evaluate("globalThis.__rtStats")) as RealtimeStats;
  const hostTicks = new Map<number, number>();
  for (const [tick, at] of stats.snapshots) if (!hostTicks.has(tick)) hostTicks.set(tick, at);
  const hostMissing = expected.filter((t) => !hostTicks.has(t));
  const w0 = hostTicks.get(T0) ?? Number.NaN;
  const w1 = hostTicks.get(T1) ?? Number.NaN;
  const hostGaps: number[] = [];
  for (let t = T0 + 2; t <= T1; t += 2) {
    const a = hostTicks.get(t - 2);
    const b = hostTicks.get(t);
    if (a !== undefined && b !== undefined) hostGaps.push(b - a);
  }
  const bursts = hostGaps.filter((g) => g < 15).length;
  const slow = hostGaps.filter((g) => g > 200).length;
  const windowMs = w1 - w0;
  const pausesInWindow = last && atStart ? last.pauses - atStart.pauses : stats.pauses;
  const lat = stats.saveLatencies.slice(atStart?.latencies ?? 0);

  // -- guest figures
  const guestRows = bots.map((b) => {
    const missing = missingOf(b);
    const gaps: number[] = [];
    for (let t = T0 + 2; t <= T1; t += 2) {
      const a = b.wire.ticks.get(t - 2);
      const c = b.wire.ticks.get(t);
      if (a !== undefined && c !== undefined) gaps.push(c - a);
    }
    const aTime = b.wire.ticks.get(T0);
    const bTime = b.wire.ticks.get(T1);
    const aBytes = b.wire.inAtTick.get(T0);
    const bBytes = b.wire.inAtTick.get(T1);
    const perSecond =
      aTime !== undefined && bTime !== undefined && aBytes !== undefined && bBytes !== undefined
        ? ((bBytes - aBytes) / (bTime - aTime)) * 1000
        : Number.NaN;
    return { bot: b, missing, gaps, perSecond };
  });
  const allGaps = guestRows.flatMap((r) => r.gaps);
  const guestDown = guestRows.map((r) => r.perSecond).filter(Number.isFinite);

  // -- host traffic in the window
  const inWindow = (list: FrameLog[]) => list.filter((f) => f.t >= w0 && f.t <= w1);
  const upBytes = inWindow(host.sent).reduce((s, f) => s + f.bytes, 0);
  const downBytes = inWindow(host.received).reduce((s, f) => s + f.bytes, 0);
  const sizeOf = (list: FrameLog[], match: (k: string) => boolean) =>
    max(list.filter((f) => match(f.kind)).map((f) => f.bytes));
  const maxCommit = sizeOf(host.sent, (k) => k === "commit");
  const commits = host.sent.filter((f) => f.kind === "commit");
  const commitsInWindow = inWindow(commits).map((f) => f.bytes);
  const biggest = commits.reduce(
    (a, b) => (b.bytes > a.bytes ? b : a),
    commits[0] ?? { t: 0, bytes: 0, kind: "" },
  );
  log(
    `commits: ${commits.length} in the run; in window p50 ${fmt(percentile(commitsInWindow, 50), 0)} B, max ${fmt(max(commitsInWindow), 0)} B; biggest of the run ${biggest.bytes} B at ${fmt((biggest.t - started) / 1000)} s after Start; first five: ${commits
      .slice(0, 5)
      .map((c) => c.bytes)
      .join(", ")}`,
  );
  const commitsPlaying = max(commits.filter((c) => c.t >= started + 500).map((c) => c.bytes));
  const maxFullSent = sizeOf(host.sent, (k) => k === "send:f");
  const maxHostMsg = Math.max(
    max(host.sent.map((f) => f.bytes)),
    max(host.received.map((f) => f.bytes)),
  );
  const maxBotMsg = Math.max(...bots.map((b) => Math.max(b.wire.maxIn, b.wire.maxOut)));
  const maxFullSeen = Math.max(maxFullSent || 0, ...bots.map((b) => b.wire.maxFullIn));

  // -- relay figures
  const loopIn = relay.loop.filter((s) => s.t >= w0 && s.t <= w1 + 1000);
  const savedAts = [
    ...new Set(health.filter((h) => h.t >= w0 && h.t <= w1 + 1000).map((h) => h.savedAt)),
  ];
  const savesInWindow = savedAts.filter((s) => s >= w0 - SNAPSHOT_MS && s <= w1 + 1000).length;
  const mtimeChanges = new Set(
    mtimes.filter((m) => m.t >= w0 && m.t <= w1 + 1000).map((m) => m.mtime),
  ).size;
  const infos = health
    .filter((h) => h.t >= w0)
    .map((h) => h.info)
    .filter((i) => i !== null);
  const fileBytes = (() => {
    try {
      return statSync(relay.stateFile).size;
    } catch {
      return 0;
    }
  })();

  // -- round still going?
  const ended = bots.filter((b) => b.session.getSnapshot().phase !== "playing").length;
  const alive = bots.filter((b) => {
    const view = b.session.getSnapshot().view;
    return view?.seat != null && view.game?.game.players[view.seat]?.alive === true;
  }).length;

  // -- the host change (host tab closed): bytes and time to first restored frame on a guest
  const tClose = wall();
  await host.page.close();
  await sleep(6000);
  const CHANGE_S = 5;
  const downAfter = bots.map(
    (b) =>
      cumulativeAt(b.wire.tIn, b.wire.cIn, tClose + CHANGE_S * 1000) -
      cumulativeAt(b.wire.tIn, b.wire.cIn, tClose),
  );
  const upAfter = bots.map(
    (b) =>
      cumulativeAt(b.wire.tOut, b.wire.cOut, tClose + CHANGE_S * 1000) -
      cumulativeAt(b.wire.tOut, b.wire.cOut, tClose),
  );
  const newHost = bots.reduce(
    (best, b) => ((b.stats()?.saves ?? 0) > (best.stats()?.saves ?? 0) ? b : best),
    bots[0] as Bot,
  );
  const hostDown = downAfter[bots.indexOf(newHost)] ?? 0;
  const guestsDownAfter = downAfter.filter((_, i) => bots[i] !== newHost);
  const restoredAt = bots
    .map((b) => (b.stats()?.restoredFrames ?? []).find((t) => t > tClose))
    .filter((t): t is number => t !== undefined)
    .map((t) => t - tClose);
  const newHostSaves = newHost.stats()?.saves ?? 0;

  // -- results
  const botErrors = bots.flatMap((b) => b.wire.errors.map((e) => `bot ${b.index}: ${e}`));
  const relayErrors = [...relay.errors, ...botErrors.slice(0, 5), ...host.hostErrors];
  const expectedSnaps = expected.length;

  printTable("Normal play (30 s window, loopback)", [
    [
      "host up",
      `${kb(upBytes / WINDOW_S)}/s  (${fmt(upBytes / (windowMs / 1000) / 1000, 1)} kB/s over the measured ${fmt(windowMs / 1000, 2)} s)`,
    ],
    ["host down (19 guests' controls)", `${kb(downBytes / WINDOW_S)}/s`],
    [
      "per-guest down",
      `mean ${kb(guestDown.reduce((a, b) => a + b, 0) / Math.max(1, guestDown.length))}/s, max ${kb(max(guestDown))}/s`,
    ],
    [
      "per-guest snapshot gap",
      `max ${fmt(max(allGaps))} ms, p99 ${fmt(percentile(allGaps, 99))} ms, p50 ${fmt(percentile(allGaps, 50))} ms (spacing is 66.7 ms)`,
    ],
    [
      "host tick spacing (per 2 ticks)",
      `p50 ${fmt(percentile(hostGaps, 50))} ms, p99 ${fmt(percentile(hostGaps, 99))} ms, max ${fmt(max(hostGaps))} ms`,
    ],
    ["catch-up bursts (snapshots <15 ms apart)", `${bursts};  stalls over 200 ms: ${slow}`],
    ["900 ticks took", `${fmt(windowMs, 0)} ms (ideal ${WINDOW_S * 1000} ms)`],
    [
      "save confirmation latency",
      `p50 ${fmt(percentile(lat, 50))} ms, p99 ${fmt(percentile(lat, 99))} ms, max ${fmt(max(lat))} ms (${lat.length} saves)`,
    ],
    ["host pauses (late confirmation)", `${pausesInWindow} in window, ${stats.pauses} in the run`],
    [
      "largest commit / full game / any message",
      `${fmt(maxCommit, 0)} B / ${fmt(maxFullSeen, 0)} B / ${fmt(Math.max(maxHostMsg, maxBotMsg), 0)} B`,
    ],
    [
      "relay event-loop block (window)",
      `max ${fmt(max(loopIn.map((s) => s.max)))} ms, p99 of seconds ${fmt(
        percentile(
          loopIn.map((s) => s.max),
          99,
        ),
      )} ms (idle reads ~5 ms)`,
    ],
    [
      "relay snapshot write",
      `serialize max ${fmt(max(infos.map((i) => i.serializeMs)), 2)} ms, longest block ${fmt(max(infos.map((i) => i.maxBlockMs)), 2)} ms, write ${fmt(max(infos.map((i) => i.writeMs)), 2)} ms`,
    ],
    [
      "state file",
      `${kb(fileBytes)}; saves seen in window: ${savesInWindow} (healthz), ${mtimeChanges} (mtime)`,
    ],
  ]);
  printTable(`Host change (host tab closed, first ${CHANGE_S} s)`, [
    [
      "per-guest down (the other 18)",
      `mean ${kb(guestsDownAfter.reduce((a, b) => a + b, 0) / guestsDownAfter.length)}, max ${kb(max(guestsDownAfter))} (${kb(guestsDownAfter.reduce((a, b) => a + b, 0) / guestsDownAfter.length / CHANGE_S)}/s)`,
    ],
    [
      `new host (guest ${newHost.index}) down`,
      `${kb(hostDown)} (${kb(hostDown / CHANGE_S)}/s, the 18 guests' controls)`,
    ],
    ["new host up", `${kb(max(upAfter))} (guest ${newHost.index}, ${newHostSaves} saves)`],
    [
      "first restored frame on a guest",
      `${restoredAt.length > 0 ? `${fmt(Math.min(...restoredAt), 0)} ms after the close (all ${restoredAt.length} guests by ${fmt(max(restoredAt), 0)} ms)` : "none seen"}`,
    ],
  ]);

  gates.push(
    {
      name: `host completed ${WINDOW_TICKS} ticks, ${expectedSnaps} snapshots by number, none skipped`,
      ok:
        hostMissing.length === 0 &&
        Number.isFinite(windowMs) &&
        Math.abs(windowMs - WINDOW_S * 1000) <= 250 &&
        slow === 0,
      detail: `${expectedSnaps - hostMissing.length}/${expectedSnaps} numbers, ${fmt(windowMs, 0)} ms for ${WINDOW_S} s, ${slow} stalls over 200 ms`,
    },
    {
      name: `each guest got all ${expectedSnaps} snapshots`,
      ok: guestRows.every((r) => r.missing.length === 0),
      detail: guestRows.every((r) => r.missing.length === 0)
        ? `all ${bots.length} guests complete`
        : guestRows
            .filter((r) => r.missing.length > 0)
            .map((r) => `guest ${r.bot.index} missing ${r.missing.length}`)
            .join(", "),
    },
    {
      name: "no pause for a late save confirmation",
      ok: pausesInWindow === 0,
      detail: `${pausesInWindow} pauses in the window`,
    },
    {
      name: "no relay error on any connection",
      ok: relayErrors.length === 0 && bots.every((b) => !b.wire.closed),
      detail: relayErrors.length === 0 ? "none" : relayErrors.slice(0, 5).join(" | "),
    },
    {
      name: "every save during play under 32,000 B",
      ok: commitsPlaying < MAX_SAVE_BYTES,
      detail: `${fmt(commitsPlaying, 0)} B`,
    },
    {
      name: "every commit under 32,000 B (lobby and Start included)",
      ok: maxCommit < MAX_SAVE_BYTES,
      detail: `${fmt(maxCommit, 0)} B; ${commits.filter((c) => c.bytes >= MAX_SAVE_BYTES).length} over`,
    },
    {
      name: "every full-game message under 32,000 B",
      ok: !(maxFullSeen >= MAX_FULL_GAME_BYTES),
      detail: `${fmt(maxFullSeen, 0)} B`,
    },
    {
      name: "every message under 262,144 B",
      ok: Math.max(maxHostMsg, maxBotMsg) < MAX_MESSAGE_BYTES,
      detail: `${fmt(Math.max(maxHostMsg, maxBotMsg), 0)} B`,
    },
    {
      name: "at least two file saves in the window",
      ok: savesInWindow >= 2 && mtimeChanges >= 2,
      detail: `${savesInWindow} healthz, ${mtimeChanges} mtime`,
    },
    {
      name: "the round was still running",
      ok: ended === 0,
      detail: `${ended} guests saw it end; ${alive} of ${bots.length} guests alive at the end`,
    },
  );
  if (host.pageProblems.length > 0) {
    log(
      `\nhost page logged ${host.pageProblems.length} problems; first: ${host.pageProblems.slice(0, 3).join(" | ")}`,
    );
  }
  return printGates(gates);
}

runMain(main);
