/**
 * Mine or Die 20-player load test (slice 2C, d127). It starts the real relay as a child process and
 * plays the real game through the real real-time sessions, all in this process:
 *
 *   - the OWNER is a `createRealtimeSession` that runs the simulation in process (the same code a
 *     worker runs, on the system clock), on a large world (default 2,048 tiles a side) with a
 *     factory of closed belt rings (default 6,000 belts or more) full of moving items;
 *   - 19 GUESTS are `createRealtimeSession` clients joining through the relay on real WebSockets,
 *     each with a mounted handle that sends controls (with the view size, `vw` and `vh`, that sets
 *     its area radius) and walks apart across the factory;
 *   - after every seat has its first full view and a warm-up there is a measured window, then a 21st
 *     client tries to join and must be refused with no change for the 20.
 *
 *   npm run loadtest:mine-or-die -w @games/relay
 *   npm run loadtest:mine-or-die -w @games/relay -- --window-s 20 --runs mixed-short
 *
 * Runs (all of them by default, `--runs a,b`):
 *   mixed-short   10 guests at a desktop view (96 x 96, radius 4), 9 at a phone view (32 x 32, radius 2),
 *                 short names, no chat or actions
 *   mixed-worst   the same, the worst legal roster (20 names of 32 three-byte characters), with chat
 *                 and actions running (one refused action each, kept in the checkpoint)
 *   r4-short      all 19 guests at radius 4, short names
 *   r4-worst      all 19 guests at radius 4, the worst roster, chat and actions
 *
 * Options: --window-s S (measured window, default 60), --warmup-s S (after the last first full view,
 * default 5), --side N (default 2048), --belts N (at least, default 6000), --belt-items N (items on
 * every belt tile, 1 to 4, default 2), --chat-every-ms MS (a message per player, default 4000),
 * --first-view-timeout-s S (default 90), --snapshot-ms MS (relay state file interval, default 5000,
 * as in production), --relay-port P (default 6793), --runs LIST.
 *
 * The owner is a seat too (desktop view). Every seat has the `ghost` flag from the start, so a
 * walker is never stuck on terrain; it changes nothing the area sends. Exits 0 only when every
 * criterion of every run passes. The child process is closed on exit, also on failure.
 */
import { join } from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { game as realGame } from "@games/mine-or-die/game";
import { webSocketTransport } from "@games/net";
import {
  AREA_COMMIT_BYTES,
  createRealtimeSession,
  MAX_SAVE_BYTES,
  OWNER_UPLOAD_BYTES_PER_S,
} from "@games/realtime";
import {
  argValue,
  fmt,
  freePort,
  type Gate,
  max,
  percentile,
  printGates,
  runMain,
  sleep,
  startRelayChild,
  tempDir,
} from "./boxed-in-common";

const WINDOW_S = Number(argValue("window-s") ?? 60);
const WARMUP_S = Number(argValue("warmup-s") ?? 5);
const SIDE = Number(argValue("side") ?? 2048);
const BELTS = Number(argValue("belts") ?? 6000);
const BELT_ITEMS = Math.min(4, Math.max(1, Number(argValue("belt-items") ?? 2)));
const CHAT_EVERY_MS = Number(argValue("chat-every-ms") ?? 4000);
const FIRST_VIEW_TIMEOUT_S = Number(argValue("first-view-timeout-s") ?? 90);
const SNAPSHOT_MS = Number(argValue("snapshot-ms") ?? 5000);
const RELAY_PORT = Number(argValue("relay-port") ?? 6793);

const PLAYERS = 20;
const CHUNK = 16;
const SNAPSHOTS_PER_S = 15;
/** A guest must get at least this many snapshots a second (98% of the 15 the host makes). */
const MIN_SNAPSHOTS_PER_S = SNAPSHOTS_PER_S * 0.98;
const MBIT = 125_000;
const VIEW_DESKTOP = { vw: 96, vh: 96, radius: 4 };
const VIEW_PHONE = { vw: 32, vh: 32, radius: 2 };

// -- the world: a factory of belt rings -------------------------------------------------------

type WorldDef = NonNullable<typeof realGame.world>;
type World = ReturnType<WorldDef["create"]>;

const RING = 40;
const PITCH = 44;
const COLS = 8;
const BELTS_PER_RING = 4 * (RING - 1);

interface Layout {
  rings: number;
  rows: number;
  x0: number;
  y0: number;
}

function layoutFor(side: number, belts: number): Layout {
  const rings = Math.ceil(belts / BELTS_PER_RING);
  const rows = Math.ceil(rings / COLS);
  const centre = side / 2;
  return { rings, rows, x0: centre + 60, y0: Math.round(centre - (rows * PITCH) / 2) };
}

/** Where seat `i` starts: the middle of one ring, the seats spread over the rings. */
function homeOf(layout: Layout, i: number): { x: number; y: number } {
  const cell = Math.min(layout.rings - 1, Math.floor((i * layout.rings) / PLAYERS));
  return {
    x: layout.x0 + (cell % COLS) * PITCH + RING / 2 + 0.5,
    y: layout.y0 + Math.floor(cell / COLS) * PITCH + RING / 2 + 0.5,
  };
}

/**
 * Closed rings of belt, one tile apart from the next ring's, each tile holding `items` iron ore: the
 * items circulate for ever, so every belt chunk changes on every save tick.
 */
function buildFactory(world: World, layout: Layout, items: number): number {
  let built = 0;
  const spacing = Math.floor(16 / items);
  const put = (x: number, y: number, rot: 0 | 1 | 2 | 3): void => {
    const cx = Math.floor(x / CHUNK);
    const cy = Math.floor(y / CHUNK);
    const key = `${cx},${cy}`;
    const delta = world.chunks[key] ?? {};
    world.chunks[key] = delta;
    const index = (y - cy * CHUNK) * CHUNK + (x - cx * CHUNK);
    delta.b = {
      ...delta.b,
      [index]: { id: world.nextId, kind: "belt", x, y, rot, by: "factory" },
    };
    world.nextId += 1;
    const q = Array.from({ length: items }, (_, j): ["iron-ore", number] => [
      "iron-ore",
      16 - j * spacing,
    ]);
    delta.belt = { ...delta.belt, [index]: { q } };
    world.overview.buildingAdded(x, y);
    built += 1;
  };
  for (let n = 0; n < layout.rings; n++) {
    const x0 = layout.x0 + (n % COLS) * PITCH;
    const y0 = layout.y0 + Math.floor(n / COLS) * PITCH;
    const last = RING - 1;
    for (let i = 0; i < last; i++) put(x0 + i, y0, 0);
    for (let j = 0; j < last; j++) put(x0 + last, y0 + j, 1);
    for (let i = 0; i < last; i++) put(x0 + last - i, y0 + last, 2);
    for (let j = 0; j < last; j++) put(x0, y0 + last - j, 3);
  }
  return built;
}

/** The game with the factory in its world and the seats spread over it at Start. */
function loadedGame(layout: Layout, items: number, onBuilt: (belts: number) => void) {
  const def = realGame.world;
  if (!def) throw new Error("mine-or-die has no world");
  const game: typeof realGame = {
    ...realGame,
    setup(ctx) {
      const head = realGame.setup(ctx);
      ctx.players.forEach((p, i) => {
        const player = head.players[p.id];
        if (!player) return;
        const home = homeOf(layout, i);
        player.x = home.x;
        player.y = home.y;
        player.ghost = true;
      });
      return head;
    },
    world: {
      ...def,
      create(input) {
        const world = def.create(input);
        onBuilt(buildFactory(world, layout, items));
        return world;
      },
    },
  };
  return game;
}

// -- the wire ---------------------------------------------------------------------------------

/** Number of entries of the time-ordered `times` at or before `t`. */
function countAt(times: readonly number[], t: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((times[mid] as number) <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Cumulative value at `t` from time-ordered samples. */
function cumAt(times: readonly number[], cum: readonly number[], t: number): number {
  const n = countAt(times, t);
  return n === 0 ? 0 : (cum[n - 1] as number);
}

const utf8 = (text: string): number => Buffer.byteLength(text);

interface CommitRecord {
  at: number;
  bytes: number;
  /** The checkpoint part: the commit without `out`. */
  bare: number;
  /** The `out` entries (area pieces). */
  out: number;
}

/** What one client saw and sent on its socket. Times are `Date.now()`. */
class Wire {
  tIn: number[] = [];
  cIn: number[] = [];
  tOut: number[] = [];
  cOut: number[] = [];
  inBytes = 0;
  outBytes = 0;
  /** Area pieces received (`k` "ar"), and their bytes. */
  tArea: number[] = [];
  cArea: number[] = [];
  areaBytes = 0;
  /** Arrival of each snapshot (`k` "s"). */
  snaps: number[] = [];
  errors: string[] = [];
  commits: CommitRecord[] = [];
  closed = false;

  onMessage(data: unknown): void {
    if (typeof data !== "string") return;
    const size = utf8(data);
    const at = Date.now();
    this.inBytes += size;
    this.tIn.push(at);
    this.cIn.push(this.inBytes);
    let m: { t?: string; code?: string; message?: string; d?: { k?: string } };
    try {
      m = JSON.parse(data);
    } catch {
      this.errors.push("unparseable");
      return;
    }
    if (m.t === "error") this.errors.push(m.code ?? "error");
    else if (m.t === "bye") this.errors.push("bye");
    else if (m.t === "msg" && m.d) {
      if (m.d.k === "s") this.snaps.push(at);
      else if (m.d.k === "ar") {
        this.areaBytes += size;
        this.tArea.push(at);
        this.cArea.push(this.areaBytes);
      }
    }
  }

  onSend(data: string): void {
    const size = utf8(data);
    const at = Date.now();
    this.outBytes += size;
    this.tOut.push(at);
    this.cOut.push(this.outBytes);
    if (data.startsWith('{"t":"commit"')) {
      const m = JSON.parse(data) as { out?: unknown };
      const out = m.out === undefined ? 0 : utf8(JSON.stringify(m.out));
      const { out: _out, ...rest } = m;
      this.commits.push({ at, bytes: size, bare: utf8(JSON.stringify(rest)), out });
    }
  }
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

// -- the seats --------------------------------------------------------------------------------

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

interface Shared {
  layout: Layout;
  /** Seats walk and (with `activity`) chat and act once this is true. */
  walking: boolean;
  stopped: boolean;
  activity: boolean;
}

interface Role {
  vw: number;
  vh: number;
  radius: number;
}

function makeSeat(
  game: ReturnType<typeof loadedGame>,
  url: string,
  index: number,
  name: string,
  role: Role,
  shared: Shared,
) {
  const wire = new Wire();
  const rand = mulberry32(5000 + index);
  const session = createRealtimeSession(game, {
    transport: webSocketTransport(url, socketClass(wire)),
    stats: true,
    reconnect: { minMs: 200, maxMs: 2000 },
  });
  type Handle = ReturnType<typeof session.attach>;
  let handle: Handle | null = null;
  const home = homeOf(shared.layout, index);
  const seat = {
    index,
    name,
    role,
    wire,
    session,
    startedAt: 0,
    firstGameAt: null as number | null,
    firstFullAt: null as number | null,
    actions: { accepted: 0, refused: 0, other: 0 },
    chat: { sent: 0, slow: 0 },
    think,
  };
  let heading = rand() * Math.PI * 2;
  let turnAt = 0;

  function covered(x: number, y: number): boolean {
    const cache = session.area?.get() as { chunks: Map<string, unknown> } | undefined;
    if (!cache) return false;
    const last = Math.floor(SIDE / CHUNK) - 1;
    const clamp = (v: number) => Math.max(0, Math.min(last, Math.floor(v / CHUNK)));
    const cx = clamp(x);
    const cy = clamp(y);
    for (let j = Math.max(0, cy - role.radius); j <= Math.min(last, cy + role.radius); j++) {
      for (let i = Math.max(0, cx - role.radius); i <= Math.min(last, cx + role.radius); i++) {
        if (!cache.chunks.has(`${i},${j}`)) return false;
      }
    }
    return true;
  }

  function think(now: number): void {
    const snap = session.getSnapshot();
    const view = snap.view;
    if (snap.phase !== "playing" || !view || view.seat === null || !view.game) return;
    seat.firstGameAt ??= now;
    handle ??= session.attach();
    const frame = handle.frame();
    const pos = frame.predicted ?? home;
    if (seat.firstFullAt === null && covered(pos.x, pos.y)) seat.firstFullAt = now;
    let x = 0;
    let y = 0;
    if (shared.walking && seat.firstFullAt !== null) {
      const { layout } = shared;
      const xmin = layout.x0;
      const xmax = layout.x0 + COLS * PITCH;
      const ymin = layout.y0;
      const ymax = layout.y0 + layout.rows * PITCH;
      if (now >= turnAt) {
        heading = rand() * Math.PI * 2;
        turnAt = now + 3000 + rand() * 3000;
      }
      // Near the edge of the factory: turn back towards its middle.
      if (pos.x < xmin || pos.x > xmax || pos.y < ymin || pos.y > ymax) {
        heading = Math.atan2((ymin + ymax) / 2 - pos.y, (xmin + xmax) / 2 - pos.x);
        turnAt = now + 2000;
      }
      x = Math.round(Math.cos(heading) * 8) / 8 + 0;
      y = Math.round(Math.sin(heading) * 8) / 8 + 0;
    }
    handle.setControls({ x, y, vw: role.vw, vh: role.vh });
  }

  /** One-off actions: open and close another seat's inventory; now and then one the rules refuse. */
  async function actions(): Promise<void> {
    let n = 0;
    while (!shared.stopped) {
      await sleep(700 + rand() * 300);
      if (!shared.walking || !shared.activity || !handle) continue;
      const others = session
        .getSnapshot()
        .players.map((p) => p.id)
        .filter((id) => id !== session.getSnapshot().me);
      const target = others[Math.floor(rand() * others.length)];
      n += 1;
      const action =
        n % 6 === 0
          ? ({ type: "openReport", id: 999 } as const)
          : n % 2 === 1 && target !== undefined
            ? ({ type: "openInv", player: target } as const)
            : ({ type: "closeInv" } as const);
      const answer = await handle.act(action);
      if (answer.outcome === "accepted") seat.actions.accepted += 1;
      else if (answer.outcome === "refused") seat.actions.refused += 1;
      else seat.actions.other += 1;
    }
  }

  async function chat(): Promise<void> {
    await sleep(rand() * CHAT_EVERY_MS);
    while (!shared.stopped) {
      await sleep(CHAT_EVERY_MS);
      if (!shared.walking || !shared.activity) continue;
      const line = "lots of ore on the belts over here ".repeat(3);
      const result = session.chat.send(`${name.slice(0, 4)} ${line}`.slice(0, 100));
      if (result === "sent") seat.chat.sent += 1;
      else seat.chat.slow += 1;
    }
  }

  return Object.assign(seat, {
    loops: () => [actions(), chat()],
    attached: () => handle !== null,
  });
}

type Seat = ReturnType<typeof makeSeat>;

// -- one run ----------------------------------------------------------------------------------

interface RunSpec {
  id: string;
  /** Guests at a desktop view; the others get a phone view. */
  desktop: number;
  names: "short" | "worst";
}

const RUNS: RunSpec[] = [
  { id: "mixed-short", desktop: 10, names: "short" },
  { id: "mixed-worst", desktop: 10, names: "worst" },
  { id: "r4-short", desktop: 19, names: "short" },
  { id: "r4-worst", desktop: 19, names: "worst" },
];

/** 32 characters, 3 bytes each in UTF-8, every name its own. */
const worstName = (i: number): string => "語".repeat(31) + String.fromCodePoint(0x3041 + i);
const nameFor = (spec: RunSpec, i: number): string =>
  spec.names === "short" ? (i === 0 ? "Owner" : `Guest ${i}`) : worstName(i);

interface RunResult {
  spec: RunSpec;
  gates: Gate[];
  rows: [string, string][];
  firstView: { radius: number; seconds: number[]; missing: number }[];
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const mean = (values: readonly number[]): number =>
  values.length === 0 ? Number.NaN : sum(values) / values.length;

/** "min / mean / max" of the values. */
const stat = (values: readonly number[], digits = 1): string =>
  values.length === 0
    ? "n/a"
    : [Math.min(...values), mean(values), max(values)].map((v) => fmt(v, digits)).join(" / ");

const kbs = (bytes: number): string => fmt(bytes / 1000);
const mbit = (bytes: number): string => fmt((bytes * 8) / 1e6, 2);

/** Bytes a second between two times, from cumulative samples. */
const bytesPerS = (times: number[], cum: number[], t0: number, t1: number): number =>
  (cumAt(times, cum, t1) - cumAt(times, cum, t0)) / ((t1 - t0) / 1000);

/** Messages a second between two times. */
const msgsPerS = (times: number[], t0: number, t1: number): number =>
  (countAt(times, t1) - countAt(times, t0)) / ((t1 - t0) / 1000);

/** The most messages in any second of the window. */
function peakMsgs(times: number[], t0: number, t1: number): number {
  let best = 0;
  for (let t = t0; t + 1000 <= t1; t += 250) {
    best = Math.max(best, countAt(times, t + 1000) - countAt(times, t));
  }
  return best;
}

const peersOf = (health: unknown): string => {
  const h = health as { peers?: number; connected?: number } | null;
  return JSON.stringify({ peers: h?.peers, connected: h?.connected });
};

async function run(
  spec: RunSpec,
  relay: Awaited<ReturnType<typeof startRelayChild>>,
  layout: Layout,
): Promise<RunResult> {
  const phones = 19 - spec.desktop;
  console.log(
    `\n=== ${spec.id}: ${spec.desktop} desktop + ${phones} phone guests, ${spec.names} names ===`,
  );
  let belts = 0;
  const game = loadedGame(layout, BELT_ITEMS, (n) => {
    belts = n;
  });
  const shared: Shared = {
    layout,
    walking: false,
    stopped: false,
    activity: spec.names === "worst",
  };
  const seats: Seat[] = [];
  for (let i = 0; i < PLAYERS; i++) {
    const role = i === 0 || i <= spec.desktop ? VIEW_DESKTOP : VIEW_PHONE;
    seats.push(makeSeat(game, relay.url, i, nameFor(spec, i), role, shared));
  }
  const owner = seats[0] as Seat;
  const guests = seats.slice(1);
  const code = await owner.session.create({ name: owner.name });
  for (const g of guests) await g.session.join(code, { name: g.name });
  await owner.session.configure({ seed: 7, side: SIDE });
  await Promise.all(seats.map((s) => s.session.setReady(true)));

  const timer = setInterval(() => {
    const now = Date.now();
    for (const s of seats) s.think(now);
  }, 33);
  const loops = seats.flatMap((s) => s.loops());
  void loops;
  const startedAt = Date.now();
  await owner.session.start();
  console.log(`started: ${belts} belts, ${SIDE} x ${SIDE} tiles, ${layout.rings} rings`);

  // First full views: every seat holds the whole square of its radius.
  const deadline = startedAt + FIRST_VIEW_TIMEOUT_S * 1000;
  while (Date.now() < deadline && seats.some((s) => s.firstFullAt === null)) await sleep(100);
  const missing = seats.filter((s) => s.firstFullAt === null).length;
  const took = fmt((Date.now() - startedAt) / 1000);
  console.log(`first full views: ${PLAYERS - missing} of ${PLAYERS} in ${took} s`);

  shared.walking = true;
  await sleep(WARMUP_S * 1000);

  const loopDelay = monitorEventLoopDelay({ resolution: 10 });
  loopDelay.enable();
  const cpu0 = process.cpuUsage();
  const t0 = Date.now();
  await sleep(WINDOW_S * 1000);
  const t1 = Date.now();
  const cpu = process.cpuUsage(cpu0);
  loopDelay.disable();
  const seconds = (t1 - t0) / 1000;

  // The 21st client.
  const rosterOf = (s: Seat): string =>
    s.session
      .getSnapshot()
      .players.map((p) => p.id)
      .join(",");
  const before = { health: await relay.healthz(), rosters: seats.map(rosterOf) };
  const extraWire = new Wire();
  const extra = createRealtimeSession(game, {
    transport: webSocketTransport(relay.url, socketClass(extraWire)),
    reconnect: { minMs: 200, maxMs: 2000 },
  });
  let refusal: string | null = null;
  try {
    await Promise.race([
      extra.join(code, { name: "Number twenty-one" }),
      sleep(10_000).then(() => {
        throw new Error("no answer within 10 s");
      }),
    ]);
  } catch (error) {
    refusal = error instanceof Error ? error.message : String(error);
  }
  extra.destroy();
  await sleep(2000);
  const after = { health: await relay.healthz(), rosters: seats.map(rosterOf) };
  const unchanged =
    before.rosters.every((r, i) => r === after.rosters[i]) &&
    before.rosters.every((r) => r.split(",").length === PLAYERS) &&
    peersOf(before.health) === peersOf(after.health) &&
    seats.every((s) => !s.wire.closed) &&
    owner.session.joiners().length === 0;

  // -- figures --------------------------------------------------------------------------------
  const ow = owner.wire;
  const ownerUp = bytesPerS(ow.tOut, ow.cOut, t0, t1);
  let ownerUp1 = 0;
  let ownerUp5 = 0;
  for (let t = t0; t + 5000 <= t1; t += 250) {
    ownerUp1 = Math.max(ownerUp1, bytesPerS(ow.tOut, ow.cOut, t, t + 1000));
    ownerUp5 = Math.max(ownerUp5, bytesPerS(ow.tOut, ow.cOut, t, t + 5000));
  }
  const ownerMsgsUp = msgsPerS(ow.tOut, t0, t1);
  const downs = guests.map((g) => bytesPerS(g.wire.tIn, g.wire.cIn, t0, t1));
  const msgsIn = sum(seats.map((s) => msgsPerS(s.wire.tOut, t0, t1)));
  const msgsOut = sum(seats.map((s) => msgsPerS(s.wire.tIn, t0, t1)));
  const windowCommits = ow.commits.filter((c) => c.at >= t0 && c.at <= t1);
  const maxCommit = max(ow.commits.map((c) => c.bytes));
  const maxBare = max(ow.commits.map((c) => c.bare));
  const maxCommitWindow = max(windowCommits.map((c) => c.bytes));
  const areaOut = sum(windowCommits.map((c) => c.out)) / seconds;
  const inWindow = (times: number[]): number[] => times.filter((t) => t >= t0 && t <= t1);
  const snapRates = guests.map((g) => inWindow(g.wire.snaps).length / seconds);
  const snapGaps = guests.flatMap((g) => {
    const times = inWindow(g.wire.snaps);
    return times.slice(1).map((t, i) => t - (times[i] as number));
  });
  const areaIn = guests.map((g) => bytesPerS(g.wire.tArea, g.wire.cArea, t0, t1));
  const made = (owner.session.stats()?.snapshots ?? []).filter(
    ([, wall]) => wall >= t0 && wall <= t1,
  );
  const madeRate = made.length / seconds;
  const firstMade = made[0]?.[0] ?? 0;
  const lastMade = made[made.length - 1]?.[0] ?? 0;
  const ticks = made.length > 1 ? (lastMade - firstMade) / seconds : Number.NaN;
  const errorsOf = (s: Seat, limited: boolean): string[] =>
    s.wire.errors.filter((e) => (e === "rate-limited") === limited);
  const rateLimited = sum(seats.map((s) => errorsOf(s, true).length));
  const otherErrors = seats.flatMap((s) => errorsOf(s, false).map((e) => `${s.index}:${e}`));
  const relayLoop = relay.loop.filter((r) => r.t >= t0 && r.t <= t1);
  const firstView = [2, 4].map((radius) => {
    const group = seats.filter((s) => s.role.radius === radius);
    const times = group.flatMap((s) => (s.firstFullAt === null ? [] : [s.firstFullAt]));
    return {
      radius,
      seconds: times.map((t) => (t - startedAt) / 1000),
      missing: group.length - times.length,
    };
  });
  /** Belt tiles a seat's area cache holds: shows that the factory really reached the guests. */
  const beltsHeld = (s: Seat): number => {
    const cache = s.session.area?.get() as
      | { chunks: Map<string, { delta: { b?: Record<string, { kind: string }> } }> }
      | undefined;
    if (!cache) return 0;
    let n = 0;
    for (const chunk of cache.chunks.values()) {
      for (const b of Object.values(chunk.delta.b ?? {})) if (b.kind === "belt") n += 1;
    }
    return n;
  };
  const heldBy = (radius: number): number[] =>
    seats.filter((s) => s.role.radius === radius).map(beltsHeld);
  const count = (pick: (s: Seat) => number): number => sum(seats.map(pick));
  const actions = {
    accepted: count((s) => s.actions.accepted),
    refused: count((s) => s.actions.refused),
    other: count((s) => s.actions.other),
  };
  const chats = count((s) => s.chat.sent);
  const busiestOwner = peakMsgs(ow.tOut, t0, t1);
  const busiestGuest = max(guests.map((g) => peakMsgs(g.wire.tOut, t0, t1)));

  const gates: Gate[] = [
    {
      name: "owner upload under 2 Mbit/s",
      ok: ownerUp < 2 * MBIT,
      detail: `${kbs(ownerUp)} kB/s = ${mbit(ownerUp)} Mbit/s (limit 250 kB/s; the bucket's own rate is ${OWNER_UPLOAD_BYTES_PER_S / 1000} kB/s)`,
    },
    {
      name: "no commit over 64 KB",
      ok: maxCommit <= AREA_COMMIT_BYTES && maxBare < MAX_SAVE_BYTES,
      detail: `largest commit ${maxCommit} B (limit ${AREA_COMMIT_BYTES}), checkpoint part ${maxBare} B (limit ${MAX_SAVE_BYTES})`,
    },
    {
      name: "15 snapshots a second at every guest",
      ok: snapRates.every((r) => r >= MIN_SNAPSHOTS_PER_S) && madeRate >= MIN_SNAPSHOTS_PER_S,
      detail: `guests min ${fmt(Math.min(...snapRates), 2)}, mean ${fmt(mean(snapRates), 2)}/s; owner made ${fmt(madeRate, 2)}/s (need ${fmt(MIN_SNAPSHOTS_PER_S, 2)})`,
    },
    {
      name: "no relay rate-limit refusals",
      ok: rateLimited === 0,
      detail: `${rateLimited} (busiest connection: owner ${busiestOwner}/s of 120, guest ${busiestGuest}/s of 60)`,
    },
    {
      name: "21st client refused, the 20 unchanged",
      ok: refusal !== null && unchanged,
      detail: `${refusal === null ? "it joined" : `refused: ${refusal}`}; rosters, relay peers and sockets ${unchanged ? "unchanged" : "CHANGED"}`,
    },
    {
      name: "every seat got its first full view",
      ok: missing === 0,
      detail: `${PLAYERS - missing} of ${PLAYERS}`,
    },
  ];

  const cpuPercent = ((cpu.user + cpu.system) / 1000 / (seconds * 1000)) * 100;
  const gapText = [percentile(snapGaps, 50), percentile(snapGaps, 99), max(snapGaps)]
    .map((v) => fmt(v, 0))
    .join(" / ");
  const rows: [string, string][] = [
    [
      "world",
      `${SIDE} x ${SIDE}, ${belts} belts with ${BELT_ITEMS} items each, window ${fmt(seconds, 0)} s after ${WARMUP_S} s warm-up`,
    ],
    [
      "owner upload (mean / peak 5 s / peak 1 s)",
      `${[ownerUp, ownerUp5, ownerUp1].map(kbs).join(" / ")} kB/s = ${[ownerUp, ownerUp5, ownerUp1].map(mbit).join(" / ")} Mbit/s`,
    ],
    ["owner area in commits", `${kbs(areaOut)} kB/s`],
    ["guest download (min / mean / max)", `${stat(downs.map((d) => d / 1000))} kB/s`],
    ["guest area received (min / mean / max)", `${stat(areaIn.map((d) => d / 1000))} kB/s`],
    [
      "relay messages (in from clients / out to clients)",
      `${fmt(msgsIn, 0)} / ${fmt(msgsOut, 0)} per s (owner sends ${fmt(ownerMsgsUp, 0)}/s)`,
    ],
    [
      "largest commit (window / run), checkpoint part",
      `${maxCommitWindow} / ${maxCommit} B, ${maxBare} B`,
    ],
    [
      "snapshots at guests (min / mean / max)",
      `${stat(snapRates, 2)} per s; gap p50 / p99 / max ${gapText} ms`,
    ],
    ["owner simulation", `${fmt(madeRate, 2)} snapshots/s, ${fmt(ticks, 2)} ticks/s`],
    [
      "rate-limit refusals / other errors",
      `${rateLimited} / ${otherErrors.length === 0 ? "none" : otherErrors.slice(0, 5).join(" ")}`,
    ],
    [
      "chat sent, actions accepted / refused / other",
      `${chats}, ${actions.accepted} / ${actions.refused} / ${actions.other}`,
    ],
    [
      "this process (owner + 19 guests)",
      `cpu ${fmt(cpuPercent, 0)}% of a core, event loop delay p99 ${fmt(loopDelay.percentile(99) / 1e6)} ms, max ${fmt(loopDelay.max / 1e6)} ms`,
    ],
    ["relay process", `worst event-loop second ${fmt(max(relayLoop.map((r) => r.max)))} ms`],
  ];
  for (const radius of [2, 4]) {
    const held = heldBy(radius);
    if (held.length > 0) {
      rows.push([
        `belt tiles in a seat's cache, radius ${radius} (min / mean / max)`,
        stat(held, 0),
      ]);
    }
  }
  for (const f of firstView) {
    const never = f.missing > 0 ? `, ${f.missing} never` : "";
    rows.push([
      `first full view, radius ${f.radius} (${f.seconds.length + f.missing} seats; p50 / max)`,
      `${fmt(percentile(f.seconds, 50), 1)} / ${fmt(max(f.seconds), 1)} s${never}`,
    ]);
  }

  // -- teardown -------------------------------------------------------------------------------
  shared.stopped = true;
  clearInterval(timer);
  for (const s of [...guests, owner]) s.session.destroy();
  await sleep(1500);
  return { spec, gates, rows, firstView };
}

runMain(async () => {
  const wanted = argValue("runs")
    ?.split(",")
    .map((s) => s.trim());
  const specs = wanted ? RUNS.filter((r) => wanted.includes(r.id)) : RUNS;
  if (specs.length === 0) throw new Error(`--runs: none of ${RUNS.map((r) => r.id).join(", ")}`);
  const layout = layoutFor(SIDE, BELTS);
  if (layout.x0 + COLS * PITCH > SIDE || layout.y0 < 0) {
    throw new Error(`a ${SIDE} side is too small for ${layout.rings} rings`);
  }
  const state = join(tempDir("mine-or-die-load-"), "relay-state.json");
  const relay = await startRelayChild({
    port: RELAY_PORT || (await freePort()),
    stateFile: state,
    snapshotMs: SNAPSHOT_MS,
    allowedGames: "mine-or-die",
  });
  const results: RunResult[] = [];
  for (const spec of specs) results.push(await run(spec, relay, layout));
  let ok = true;
  for (const r of results) {
    console.log(`\n--- ${r.spec.id} ---`);
    const width = Math.max(...r.rows.map(([name]) => name.length));
    for (const [name, value] of r.rows) console.log(`  ${name.padEnd(width)}  ${value}`);
    ok = printGates(r.gates) && ok;
  }
  if (relay.errors.length > 0) {
    const shown = relay.errors.slice(0, 10).join("\n  ");
    console.log(`\nrelay errors (${relay.errors.length}):\n  ${shown}`);
  }
  console.log(`\n${ok ? "ALL GATES PASS" : "SOME GATES FAIL"}`);
  return ok;
});
