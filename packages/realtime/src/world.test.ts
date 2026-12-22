/**
 * 2C at core level (`createRealtimeTable` with a test `world` definition): the head-only round, the
 * way the pieces of the world travel to each seat, and the checks around it. Each test is one
 * interleaving of the spec's lists ("Area transport", "Upload budget", "Commit sizes", R3-B5,
 * R3-M4). The rows of the tables one by one, with no relay, are in `area.test.ts`.
 */
import { loadSave } from "@games/game";
import { unpackNow } from "@games/game/testing";
import { utf8Length } from "@games/net";
import type { ClientMessage, Json } from "@games/protocol";
import { encode } from "@games/protocol";
import { describe, expect, it, vi } from "vitest";
import { relayMessageBytes } from "./area";
import type { RealtimeCapture } from "./client";
import { createRealtimeTable } from "./testing";
import {
  AREA_COMMIT_BYTES,
  AREA_PIECE_BYTES,
  AREA_WINDOW_BYTES,
  defineRealtimeGame,
  MAX_SAVE_BYTES,
  OWNER_UPLOAD_BURST_BYTES,
  OWNER_UPLOAD_BYTES_PER_S,
  WORLD_LOAD_RETRY_MS,
  WORLD_LOAD_TRIES,
  WORLD_SAVE_LOST_MESSAGE,
} from "./types";
import {
  createWorldGame,
  type Head,
  startWorldTable,
  type TCache,
  type WorldFixture,
  type WorldTable,
} from "./world.fixture";

const idOf = (t: WorldTable, i: number) => t.sessions[i]?.getSnapshot().me as string;
const kindOf = (data: unknown) => (data as { k?: string } | null)?.k;
const isAck = (m: { data: unknown }) => kindOf(m.data) === "aa";

/** The cache a seat's page keeps: `predict` is handed it (its fifth argument). */
function cacheOf(fx: WorldFixture, t: WorldTable, i: number): TCache {
  t.sessions[i]?.attach().frame();
  const cache = fx.predictCache.get(i);
  if (!cache) throw new Error(`seat ${i} has no cache`);
  return cache;
}

interface Placed {
  at: number;
  seq: number;
  to: string;
  s: number;
  q: number;
  bytes: number;
  d: Json;
}
interface CommitRecord {
  at: number;
  seq: number;
  whole: number;
  bare: number;
  out: Placed[];
  /** Bytes the socket sent before this commit (as seen from the trace's start). */
  sentBefore: number;
  /** The owner's bucket counter right after the charge for this commit (`trace`'s `charged`). */
  chargedAt: number;
}

/** Everything the owner's page puts on its socket, and every ack and snapshot the guests see. */
function trace(t: WorldTable, charged: () => number = () => 0) {
  const host = idOf(t, 0);
  const commits: CommitRecord[] = [];
  const up: { at: number; bytes: number }[] = [];
  let upTotal = 0;
  const acks: { at: number; from: string; ack: Record<string, unknown> }[] = [];
  const snaps = new Map<number, number[]>();
  const guestUp = new Map<number, number[]>();
  const off1 = t.rewriteUp(0, (m: ClientMessage) => {
    const at = t.clock.now();
    const whole = utf8Length(encode(m));
    const sentBefore = upTotal;
    upTotal += whole;
    up.push({ at, bytes: whole });
    if (m.t === "commit") {
      const out: Placed[] = [];
      for (const entry of m.out ?? []) {
        // A piece goes up packed when worth it; the window counts it as the guest's page reads it.
        const d = unpackNow(entry.d) as { k?: string; s: number; q: number } | null;
        if (d?.k !== "ar") continue;
        out.push({
          at,
          seq: m.seq,
          to: entry.to as string,
          s: d.s,
          q: d.q,
          bytes: relayMessageBytes(host, d as unknown as Json),
          d: d as unknown as Json,
        });
      }
      commits.push({
        at,
        seq: m.seq,
        whole,
        bare: utf8Length(encode({ ...m, out: [] })),
        out,
        sentBefore,
        chargedAt: charged(),
      });
    }
    return undefined;
  });
  const off2 = t.observe(({ direction, player, message }) => {
    const at = t.clock.now();
    if (direction === "up" && player !== 0) {
      const list = guestUp.get(player) ?? [];
      list.push(at);
      guestUp.set(player, list);
      if (kindOf(message.data) === "aa") {
        acks.push({ at, from: message.from, ack: message.data as Record<string, unknown> });
      }
    }
    if (direction === "down" && kindOf(message.data) === "s") {
      const list = snaps.get(player) ?? [];
      list.push(at);
      snaps.set(player, list);
    }
  });
  const pieces = (to?: string) =>
    commits.flatMap((c) => c.out).filter((p) => to === undefined || p.to === to);
  return {
    commits,
    up,
    acks,
    pieces,
    off: () => {
      off1();
      off2();
    },
    /** Snapshots seat `i` was sent between two times. */
    snapshots: (i: number, from = 0, to = Number.POSITIVE_INFINITY) =>
      (snaps.get(i) ?? []).filter((at) => at >= from && at < to).length,
    /** Most acks of one guest inside any 1,000 ms. */
    maxAcksPerSecond(from: string) {
      const times = acks.filter((a) => a.from === from).map((a) => a.at);
      let most = 0;
      for (let i = 0; i < times.length; i++) {
        const n = times.filter((x) => x >= (times[i] as number) && x < (times[i] as number) + 1000);
        most = Math.max(most, n.length);
      }
      return most;
    },
    /** Most messages of one guest inside any 1,000 ms. */
    maxUpPerSecond(i: number) {
      const times = guestUp.get(i) ?? [];
      let most = 0;
      for (let k = 0; k < times.length; k++) {
        const at = times[k] as number;
        most = Math.max(most, times.filter((x) => x >= at && x < at + 1000).length);
      }
      return most;
    },
    /** The most bytes of one seat's pieces in flight at once (sent, not yet acknowledged by that guest). */
    peakWindow(to: string) {
      type Ev = { at: number; order: number; piece?: Placed; ack?: { s: number; q: number } };
      const events: Ev[] = [];
      let order = 0;
      for (const p of pieces(to)) events.push({ at: p.at, order: order++, piece: p });
      for (const a of acks) {
        if (a.from === to) {
          events.push({
            at: a.at,
            order: order++,
            ack: { s: a.ack.s as number, q: a.ack.q as number },
          });
        }
      }
      events.sort((x, y) => x.at - y.at || x.order - y.order);
      let s = -1;
      let open: Placed[] = [];
      let peak = 0;
      for (const ev of events) {
        if (ev.piece) {
          if (ev.piece.s !== s) {
            s = ev.piece.s;
            open = [];
          }
          open.push(ev.piece);
          peak = Math.max(
            peak,
            open.reduce((sum, p) => sum + p.bytes, 0),
          );
        } else if (ev.ack && ev.ack.s === s) {
          open = open.filter((p) => p.q > (ev.ack as { q: number }).q);
        }
      }
      return peak;
    },
  };
}

/** The pieces of one item of `bytes`, `per` bytes of filler each. */
function item(key: string, bytes: number, per: number): Json[] {
  const n = Math.ceil(bytes / per);
  return Array.from({ length: n }, (_, i) => ({ key, i, n, pad: "x".repeat(per) }));
}

/** Installs of a key into one cache. */
const installsOf = (fx: WorldFixture, cache: TCache, key: string) =>
  fx.installs.filter((x) => x.cache === cache.id && x.key === key).length;

/** The raw ack a hostile or confused guest could send. */
const rawAck = (t: WorldTable, over: Record<string, unknown> = {}) => ({
  k: "aa",
  r: t.game(0)?.round,
  we: 1,
  s: 1,
  cid: "page-x",
  q: 1,
  g: { marker: "raw" },
  ...over,
});
const markerSeen = (fx: WorldFixture, marker: string) =>
  fx.world().acks.some((a) => (a.news as { marker?: string } | null)?.marker === marker);

// -- the definition ------------------------------------------------------------------------------

describe("defineRealtimeGame with a world", () => {
  const base = createWorldGame().game;

  it("needs owner: fixed, and excludes saves", () => {
    expect(() => defineRealtimeGame({ ...base, owner: undefined, saves: undefined })).toThrow(
      /world needs owner: "fixed"/,
    );
    expect(() =>
      defineRealtimeGame({
        ...base,
        saves: {
          toSave: () => null,
          fromSave: () => ({ ticks: 0, pad: "" }),
          meta: () => ({}),
        } as never,
      }),
    ).toThrow(/exclude each other/);
  });

  it("derives the 2B saves hooks over the head plus the world's save data", () => {
    const saves = base.saves as NonNullable<typeof base.saves>;
    const loaded = (saves.fromSave as (d: Json, c: object) => unknown)(
      { head: { ticks: 5, pad: "" }, seed: 2, ticks: 5 },
      { gameVersion: 1 },
    );
    expect(loaded).toEqual({ head: { ticks: 5, pad: "" }, world: { seed: 2, ticks: 5 } });
    expect((saves.meta as (s: unknown) => unknown)(loaded)).toMatchObject({ day: 5 });
  });

  it("a game without a world is untouched: no saves added, no cache for predict", async () => {
    const seen: unknown[] = [];
    const plain = defineRealtimeGame<
      { n: number },
      { dx: number },
      { type: "x" },
      object,
      { n: number },
      string
    >({
      id: "plain",
      version: 1,
      minPlayers: 2,
      maxPlayers: 4,
      defaultConfig: {},
      neutralControls: { dx: 0 },
      setup: () => ({ n: 0 }),
      createScratch: () => null,
      tick: (s) => void s.n++,
      action() {},
      playerGone() {},
      result: () => null,
      snapshot: (s) => ({ n: s.n }),
      applyEvent() {},
      predict(_snap, _seat, _controls, _state, ...rest) {
        seen.push(rest[0]);
        return { x: 0, y: 0 };
      },
    });
    expect(plain.saves).toBeUndefined();
    const t = await createRealtimeTable(plain, { players: 2 });
    await t.start();
    await t.advance(500);
    t.sessions[1]?.attach().frame();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((x) => x === undefined)).toBe(true);
  });
});

// -- head-only round -----------------------------------------------------------------------------

describe("head-only round", () => {
  it("the world is never cloned, serialised or sent; the head is the round's game state", async () => {
    const fx = createWorldGame({ headPad: 100 });
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    await t.advance(4_000);
    const world = fx.world();
    expect(fx.worlds).toHaveLength(1);
    expect(world.jsonCalls).toBe(0); // no JSON.stringify or clone ever touched it
    expect(world.toSaves).toBe(0); // no save was asked: nothing serialised it either
    expect(world.ticks).toBeGreaterThan(100); // a save tick every 7 ticks: 15+ of them
    expect(tr.commits.length).toBeGreaterThan(15);
    expect(t.hostGame()?.tick).toBe(world.ticks); // ctx.world is the world the worker holds
    // The real messages: the checkpoint, the guests' copy and every commit's state hold the head only.
    for (const copy of [t.savedGame(), t.game(1), t.hostGame()]) {
      expect(JSON.stringify(copy)).not.toContain("xxxxxxxx");
      expect((copy as unknown as { game: Head }).game.pad).toHaveLength(100);
    }
    expect(t.savedGame()?.worldEpoch).toBe(1);
    expect(tr.commits.every((c) => c.bare < 2_000)).toBe(true);
  });

  it("a capture takes the head and the world's save from one tick; toSave runs once, in the worker", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 2);
    await t.advance(1_000);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "leave" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    const world = fx.world();
    expect(world.toSaves).toBe(1);
    expect(cap.state).toMatchObject({ ticks: cap.tick }); // the head
    const env = cap.toEnvelope({ worldId: "w1", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const data = env.data as { head: { ticks: number }; ticks: number };
    expect(data.head.ticks).toBe(cap.tick);
    expect(data.ticks).toBe(cap.tick); // the world's tick count: the same boundary
    expect(world.jsonCalls).toBe(0);
    const loaded = loadSave(
      { id: fx.game.id, version: fx.game.version, saves: fx.game.saves as never },
      env,
    );
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.state).toMatchObject({
        head: { ticks: cap.tick },
        world: { seed: expect.any(Number), ticks: cap.tick },
      });
    }
  });

  it("every round makes its own world and its own cache", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    const t = await startWorldTable(fx, 2);
    await t.advance(2_000);
    const first = cacheOf(fx, t, 1);
    expect(first.items.has("c0")).toBe(true);
    await t.backToLobby();
    await t.start();
    await t.advance(2_000);
    expect(fx.worlds).toHaveLength(2);
    const second = cacheOf(fx, t, 1);
    expect(second).not.toBe(first); // the cache belongs to one round
    expect(second.items.has("c0")).toBe(true);
    expect(t.savedGame()?.worldEpoch).toBe(1);
  });
});

// -- area transport ------------------------------------------------------------------------------

describe("area transport and pacing", () => {
  it("a 30 KB chunk and a 20 KB report pass a 16 KB window: credit returns on receipt, before the install", async () => {
    const fx = createWorldGame({ items: 0 });
    const t = await startWorldTable(fx, 2);
    const tr = trace(t);
    const done = new Set<string>();
    fx.world().override = (seat) => {
      if (seat === idOf(t, 0) || done.has(seat)) return [];
      done.add(seat);
      return [...item("chunk", 30_000, 5_000), ...item("report", 20_000, 5_000)];
    };
    await t.advance(6_000);
    const cache = cacheOf(fx, t, 1);
    expect([...cache.items].sort()).toEqual(["chunk", "report"]);
    const mine = tr.acks.filter((a) => a.from === idOf(t, 1));
    // The first ack came with 8 KB of credit while the 6-piece chunk was still incomplete.
    const first = mine[0]?.ack as { q: number; g: { installed: string[] } };
    expect(first.q).toBeGreaterThanOrEqual(2);
    expect(first.q).toBeLessThan(6);
    expect(first.g.installed).toEqual([]);
    const peak = tr.peakWindow(idOf(t, 1));
    expect(peak).toBeGreaterThan(8_000);
    expect(peak).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    expect(tr.pieces(idOf(t, 1)).every((p) => p.bytes <= AREA_PIECE_BYTES)).toBe(true);
  });

  it("a duplicate piece (a resent commit's out) is dropped and acknowledged again; one install", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    await t.advance(4_000);
    const g = idOf(t, 1);
    const cache = cacheOf(fx, t, 1);
    expect(installsOf(fx, cache, "c0")).toBe(1);
    const dup = tr.pieces(g)[0] as Placed;
    const before = tr.acks.filter((a) => a.from === g).length;
    t.sendRaw(0, g, dup.d);
    await t.advance(400);
    expect(installsOf(fx, cache, "c0")).toBe(1);
    const after = tr.acks.filter((a) => a.from === g);
    expect(after.length).toBeGreaterThan(before);
    expect(after[after.length - 1]?.ack.q as number).toBeGreaterThanOrEqual(dup.q);
  });

  it("an interrupted transfer: the stream restarts (s + 1), the partial item is dropped, the item is sent again and installed once; acks of the old stream are ignored", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 28_000, pieceBytes: 7_000 });
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    const g = idOf(t, 1);
    const unblock = t.block(1, "up", isAck); // the guest never acknowledges: the window stops after 2 pieces
    await t.advance(1_500);
    expect(tr.pieces(g).map((p) => [p.s, p.q])).toEqual([
      [1, 1],
      [1, 2],
    ]);
    await t.disconnect(1);
    await t.advance(100);
    unblock();
    const back = t.clock.now();
    await t.reconnect(1);
    await t.advance(3_000);
    const again = tr.pieces(g).filter((p) => p.s === 2);
    expect(again.map((p) => p.q)).toEqual([1, 2, 3, 4]); // a new stream, from piece 1 of the item
    expect(installsOf(fx, cacheOf(fx, t, 1), "c0")).toBe(1);
    expect(fx.world().resets.filter((id) => id === g)).toHaveLength(1);
    // Window after the reconnect: nothing was open, so the first piece went at once.
    expect((again[0] as Placed).at - back).toBeLessThan(1_500);
    // An ack that names the old stream counts for nothing.
    t.sendRaw(1, "host", rawAck(t, { s: 1, q: 2 }) as Json);
    await t.advance(300);
    expect(markerSeen(fx, "raw")).toBe(false);
  });

  it("a reloaded guest (a new cache id) gets its stream restarted and installs everything again; a cache id changing on a live socket resets too", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    await t.advance(4_000);
    const g = idOf(t, 1);
    const resets = () => fx.world().resets.filter((id) => id === g).length;
    // Another page's cache id on the same stream: the owner restarts it.
    const before = resets();
    t.sendRaw(1, "host", rawAck(t, { cid: "another-page", q: 1, g: {} }) as Json);
    await t.advance(1_500);
    // (The real page's own cache id then differs from the one the owner just took, so it restarts
    // once more: a changed id restarts, whoever it was.)
    expect(resets()).toBeGreaterThanOrEqual(before + 1);
    expect(tr.pieces(g).some((p) => p.s === 2 && p.q === 1)).toBe(true);
    // A real reload: a new page, a new cache.
    const old = cacheOf(fx, t, 1);
    await t.reload(1);
    await t.advance(5_000);
    const fresh = cacheOf(fx, t, 1);
    expect(fresh).not.toBe(old);
    expect([...fresh.items].sort()).toEqual(["c0", "c1", "c2"]);
    expect(installsOf(fx, fresh, "c0")).toBe(1);
  });

  it("an ack for a piece never sent, or for another round, epoch or stream, is ignored whole", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    await t.advance(1_000);
    const g = idOf(t, 1);
    const resets = fx.world().resets.length;
    for (const over of [{ q: 999 }, { r: 1 }, { we: 2 }, { s: 99 }, { q: -3 }]) {
      t.sendRaw(1, "host", rawAck(t, over) as Json);
    }
    await t.advance(500);
    expect(markerSeen(fx, "raw")).toBe(false);
    expect(fx.world().resets.length).toBe(resets);
    expect(g).toBeTruthy();
  });

  it("a slow guest (never acks, link delayed 2 s) gets at most 16 KB in flight; other guests' pieces and snapshots arrive on time", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    t.block(2, "up", isAck);
    t.delay(2, "down", 2_000);
    const from = t.clock.now();
    await t.advance(8_000);
    const slow = idOf(t, 2);
    expect(tr.pieces(slow).length).toBeGreaterThanOrEqual(1);
    expect(tr.pieces(slow).length).toBeLessThanOrEqual(2); // 2 x 6.2 KB fit, a third does not
    expect(tr.peakWindow(slow)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
    expect([...cacheOf(fx, t, 1).items].sort()).toEqual(["c0", "c1", "c2"]);
    expect(tr.snapshots(1, from + 1_000, from + 7_000)).toBeGreaterThanOrEqual(80); // 15 a second
  });

  it("a piece over 8,192 bytes is refused and reported once, its stream restarts and the seat goes on; nobody else notices", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    const g = idOf(t, 1);
    await t.advance(3_000);
    // Stream of seat 1 over again with one bad piece first.
    let bad = true;
    fx.world().override = (seat) => {
      if (seat !== g || !bad) return null;
      bad = false;
      return [{ key: "big", i: 0, n: 1, pad: "x".repeat(AREA_PIECE_BYTES) }];
    };
    t.sendRaw(1, "host", rawAck(t, { cid: "reset-me", q: 1, g: {} }) as Json); // restart seat 1's stream
    await t.advance(3_000);
    const overs = spy.mock.calls.filter((c) => String(c[0]).includes("over the limit"));
    expect(overs).toHaveLength(1);
    expect(tr.pieces(g).every((p) => p.bytes <= AREA_PIECE_BYTES)).toBe(true);
    expect(cacheOf(fx, t, 1).items.has("big")).toBe(false);
    expect(cacheOf(fx, t, 1).items.has("c0")).toBe(true); // the seat went on after the restart
    expect(cacheOf(fx, t, 2).items.has("c0")).toBe(true);
    spy.mockRestore();
  });

  it("acks stay at or under 8 a second per guest and no guest nears the relay's rate limit", async () => {
    const fx = createWorldGame({ items: 20, itemBytes: 3_000, pieceBytes: 1_000 });
    const t = await startWorldTable(fx, 4);
    const tr = trace(t);
    for (let i = 0; i < 4; i++) t.setControls(i, { dx: 1 });
    await t.advance(8_000);
    for (const i of [1, 2, 3]) {
      expect(tr.maxAcksPerSecond(idOf(t, i))).toBeLessThanOrEqual(8);
      expect(tr.maxAcksPerSecond(idOf(t, i))).toBeGreaterThan(0);
      expect(tr.maxUpPerSecond(i)).toBeLessThan(60); // 30 controls, 8 acks and a few more
      expect(t.sessions[i]?.getSnapshot().status).toBe("connected");
    }
  });

  it("the owner's own seat gets its items with no relay message: no piece to it, in any commit or send", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    const owner = idOf(t, 0);
    const sends: unknown[] = [];
    t.rewriteUp(0, (m) => {
      if (m.t === "send" && kindOf(m.d) === "ar") sends.push(m);
      return undefined;
    });
    await t.advance(5_000);
    const cache = cacheOf(fx, t, 0);
    expect([...cache.items].sort()).toEqual(["c0", "c1", "c2"]); // installed on the owner's own page
    expect(tr.pieces(owner)).toEqual([]);
    expect(sends).toEqual([]);
    // The news went to the worker straight away: the world knows it, so it stopped sending.
    expect(fx.world().acks.some((a) => a.seat === owner)).toBe(true);
    const calls = fx.world().areaCalls.filter((c) => c.seat === owner);
    expect(calls.length).toBeGreaterThan(5);
    expect(tr.acks.filter((a) => a.from === owner)).toEqual([]);
  });

  it("the owner's own page tells the worker at once what its cache wants told again, with no item installed", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    await t.advance(3_000);
    const owner = idOf(t, 0);
    let asked = false;
    fx.world().override = (seat) => {
      if (seat !== owner || asked) return null;
      asked = true;
      return [{ want: "c7" }];
    };
    await t.advance(2_000);
    expect(asked).toBe(true);
    // The piece finished no item, so nothing else would have carried the ask to the worker.
    expect(
      fx
        .world()
        .acks.some(
          (a) => a.seat === owner && (a.news as { wants?: string[] } | null)?.wants?.[0] === "c7",
        ),
    ).toBe(true);
  });

  it("predict is handed the page's area cache, on the owner's page and on a guest", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    await t.advance(6_000);
    const ownerCache = cacheOf(fx, t, 0);
    const guestCache = cacheOf(fx, t, 1);
    expect(ownerCache).not.toBe(guestCache);
    expect(ownerCache.items.size).toBe(3);
    expect(guestCache.items.size).toBe(3);
  });

  it("the world gets each seat's last accepted controls, apart from the held input", async () => {
    const fx = createWorldGame({ items: 40, itemBytes: 6_000, pieceBytes: 6_000 });
    const t = await startWorldTable(fx, 3);
    const g = idOf(t, 1);
    t.setControls(1, { dx: 7 });
    await t.advance(1_500);
    const seen = () =>
      fx
        .world()
        .areaCalls.filter((c) => c.seat === g)
        .map((c) => c.controls);
    expect(seen().at(-1)).toEqual({ dx: 7 });
    // Held input is cleared when the seat drops; the last accepted sample is not.
    await t.disconnect(1);
    await t.advance(600);
    await t.reconnect(1);
    await t.advance(300);
    expect(seen().at(-1)).toEqual({ dx: 7 });
  });
});

// -- 20 seats ------------------------------------------------------------------------------------

describe("20 seats", () => {
  it("20 seats enter at once: each gets its area, the bucket and the per-commit limits hold, snapshots keep flowing", async () => {
    const fx = createWorldGame({ items: 2, itemBytes: 12_000, pieceBytes: 6_000 });
    const t = await startWorldTable(fx, 20);
    const tr = trace(t);
    const from = t.clock.now();
    for (let i = 0; i < 20; i++) t.setControls(i, { dx: 1 });
    await t.advance(8_000);
    const caches = new Set<number>();
    for (let i = 0; i < 20; i++) {
      const cache = cacheOf(fx, t, i);
      expect([...cache.items].sort()).toEqual(["c0", "c1"]);
      caches.add(cache.id);
    }
    expect(caches.size).toBe(20);
    for (const c of tr.commits) {
      const perSeat = new Map<string, number>();
      let total = 0;
      for (const p of c.out) {
        perSeat.set(p.to, (perSeat.get(p.to) ?? 0) + p.bytes);
        total += p.bytes;
      }
      expect(total).toBeLessThanOrEqual(40_000);
      for (const bytes of perSeat.values()) expect(bytes).toBeLessThanOrEqual(8_192);
    }
    for (let i = 1; i < 20; i++) {
      expect(tr.snapshots(i, from, from + 8_000)).toBeGreaterThanOrEqual(100); // 15 a second
      expect(tr.maxAcksPerSecond(idOf(t, i))).toBeLessThanOrEqual(8);
    }
    const bytes = tr.up.reduce((sum, u) => sum + u.bytes, 0);
    expect(bytes).toBeLessThanOrEqual(OWNER_UPLOAD_BYTES_PER_S * 9 + OWNER_UPLOAD_BURST_BYTES);
  });

  it("a real-time game may declare 20 players: the 21st seat is refused (room full) and the 20 are unchanged", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    expect(fx.game.maxPlayers).toBe(20);
    const t = await createRealtimeTable(fx.game, { players: 20, seed: 5 });
    await expect(t.addPlayer("21st")).rejects.toMatchObject({ code: "room-full" });
    expect(t.hub.snapshot().rooms[0]?.seats).toHaveLength(20);
    await t.start(); // the 20 play, each gets its area
    await t.advance(3_000);
    for (let i = 0; i < 20; i++) {
      expect(t.sessions[i]?.getSnapshot().status).toBe("connected");
      expect(cacheOf(fx, t, i).items.has("c0")).toBe(true);
    }
    // In the running round the room is locked: a late 21st is refused as well, nothing changes.
    await expect(t.addPlayer("22nd")).rejects.toMatchObject({ code: "room-locked" });
    expect(t.hub.snapshot().rooms[0]?.seats).toHaveLength(20);
  });

  it("full games for recovery: at most one per save tick", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    const t = await startWorldTable(fx, 7);
    await t.advance(1_000);
    const fulls: number[] = [];
    t.observe(({ direction, message }) => {
      if (direction === "down" && kindOf(message.data) === "f") fulls.push(t.clock.now());
    });
    for (let i = 1; i < 7; i++) await t.disconnect(i);
    await t.advance(300);
    for (let i = 1; i < 7; i++) await t.reconnect(i);
    await t.advance(3_000);
    // Six guests, six full games, and never two in the same save tick (down copies per recipient
    // are one send; the observer sees one per recipient, so equal times mean one send to many).
    const times = new Map<number, number>();
    for (const at of fulls) times.set(at, (times.get(at) ?? 0) + 1);
    expect(fulls.length).toBeGreaterThanOrEqual(6);
    for (const n of times.values()) expect(n).toBe(1);
    for (let i = 1; i < 7; i++) expect(cacheOf(fx, t, i).items.has("c0")).toBe(true);
  });
});

// -- upload budget -------------------------------------------------------------------------------

describe("upload budget, 20 seats, the worst legal roster", () => {
  const names = Array.from({ length: 20 }, (_, i) => String.fromCodePoint(0x4e00 + i).repeat(32));

  it("charges the bucket with every byte the socket sent, keeps 15 snapshots a second for every guest and keeps area flowing", async () => {
    const fx = createWorldGame({ items: 200, itemBytes: 6_000, pieceBytes: 6_000 });
    const t = await startWorldTable(fx, names, {
      sessionOptions: (i) => (i === 0 ? { stats: true } : {}),
    });
    const tr = trace(t, () => t.sessions[0]?.stats()?.area?.charged as number);
    const from = t.clock.now();
    // Chat and actions run all the time.
    for (let step = 0; step < 20; step++) {
      for (let i = 1; i < 20; i += 3) {
        t.sessions[i]?.chat.send(`hello ${step}`);
        void t.sessions[i]?.attach().act({ type: "noop" });
      }
      await t.advance(250);
    }
    await t.advance(1_000);
    const span = t.clock.now() - from;
    const stats = t.sessions[0]?.stats()?.area;
    expect(stats).toBeDefined();
    const sent = tr.up.reduce((sum, u) => sum + u.bytes, 0);
    // Everything the socket sent was charged to the bucket: the charge made before each commit
    // covers every byte sent before it, so (charged - sent) is the same at every commit.
    expect(tr.commits.length).toBeGreaterThan(20);
    expect(new Set(tr.commits.map((c) => c.chargedAt - c.sentBefore)).size).toBe(1);
    expect(stats?.charged).toBeGreaterThan(0);
    // The owner's upload: baseline plus area stays inside the bucket.
    expect(sent).toBeLessThanOrEqual(
      OWNER_UPLOAD_BYTES_PER_S * (span / 1000) + OWNER_UPLOAD_BURST_BYTES + 60_000,
    );
    // Snapshots: 15 a second for every guest.
    for (let i = 1; i < 20; i++) {
      expect(tr.snapshots(i, from, from + 5_000)).toBeGreaterThanOrEqual(70);
    }
    // Area keeps flowing: every seat with queued pieces got one within 5 s.
    for (let i = 1; i < 20; i++) {
      const first = tr.pieces(idOf(t, i))[0];
      expect(first).toBeDefined();
      expect((first as Placed).at - from).toBeLessThan(5_000);
    }
    // The worst legal roster fits the commit limits.
    expect(Math.max(...tr.commits.map((c) => c.bare))).toBeLessThanOrEqual(MAX_SAVE_BYTES);
    expect(Math.max(...tr.commits.map((c) => c.whole))).toBeLessThanOrEqual(AREA_COMMIT_BYTES);
  });

  it("with queuedBytes() above 64 KB no area piece is placed and snapshots go on; it resumes when the queue drains", async () => {
    const fx = createWorldGame({ items: 200, itemBytes: 6_000, pieceBytes: 6_000 });
    const t = await startWorldTable(fx, 5);
    const tr = trace(t);
    await t.advance(1_500);
    t.setQueuedBytes(0, 70_000);
    await t.advance(300); // the commit in flight lands
    const placed = tr.pieces().length;
    const held = t.clock.now();
    await t.advance(2_000);
    expect(tr.pieces().length).toBe(placed);
    expect(tr.snapshots(1, held, held + 2_000)).toBeGreaterThanOrEqual(25);
    t.setQueuedBytes(0, 0);
    await t.advance(2_000);
    expect(tr.pieces().length).toBeGreaterThan(placed);
  });
});

// -- commit sizes --------------------------------------------------------------------------------

describe("commit sizes", () => {
  it("the checkpoint without out stays under 48,000 and the whole commit under 64,000, with 19 recipients and a head near the limit; the world is never counted", async () => {
    const fx = createWorldGame({
      items: 200,
      itemBytes: 6_000,
      pieceBytes: 6_000,
      headPad: 43_000,
    });
    const t = await startWorldTable(fx, 20);
    const tr = trace(t);
    await t.advance(6_000);
    const bare = tr.commits.map((c) => c.bare);
    const whole = tr.commits.map((c) => c.whole);
    expect(Math.max(...bare)).toBeGreaterThan(43_000); // a head near the limit
    expect(Math.max(...bare)).toBeLessThanOrEqual(MAX_SAVE_BYTES);
    expect(Math.max(...whole)).toBeLessThanOrEqual(AREA_COMMIT_BYTES);
    // The world's pieces (6 KB filler each) never sit in the part without out.
    expect(t.savedGame()?.game.pad).toHaveLength(43_000);
    expect(JSON.stringify(t.savedGame())).not.toContain("xxxxxxxx".repeat(100));
  });

  it("area rides on a commit up to the 64,000 bytes and no further: the room left after the head caps it", async () => {
    // A head of 30 KB leaves 64,000 - 30 KB - the envelope for pieces; the bucket is full at the start.
    const fx = createWorldGame({
      items: 200,
      itemBytes: 6_000,
      pieceBytes: 6_000,
      headPad: 30_000,
    });
    const t = await createRealtimeTable(fx.game, { players: 20, seed: 5 });
    const tr = trace(t);
    await t.start();
    await t.advance(3_000);
    expect(Math.max(...tr.commits.map((c) => c.whole))).toBeLessThanOrEqual(AREA_COMMIT_BYTES);
    expect(Math.max(...tr.commits.map((c) => c.bare))).toBeLessThanOrEqual(MAX_SAVE_BYTES);
    // Several seats' pieces in one commit, well over the 8 KB one seat gets, but not past the room.
    // The pieces are measured as the guests read them (a piece of filler packs to almost nothing on
    // the wire, so `whole - bare` says little); the room is planned on the raw head, an upper bound.
    const placed = Math.max(...tr.commits.map((c) => c.out.reduce((sum, p) => sum + p.bytes, 0)));
    expect(placed).toBeGreaterThan(8_000);
    expect(placed).toBeLessThanOrEqual(AREA_COMMIT_BYTES - 30_000);
  });

  it("a head over the guard is not sent and no area rides on it", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fx = createWorldGame({ items: 5, itemBytes: 6_000, pieceBytes: 6_000, headPad: 47_500 });
    const t = await startWorldTable(fx, 3);
    const tr = trace(t);
    await t.advance(2_000);
    expect(tr.commits.filter((c) => c.out.length > 0)).toEqual([]);
    expect(spy.mock.calls.some((c) => String(c[0]).includes("over the limit"))).toBe(true);
    spy.mockRestore();
  });
});

// -- R3-B5: a refused commit never leaves a window exhausted -------------------------------------

describe("R3-B5: refusal is proven by the relay, never timed", () => {
  /** A guest-1 world: 3 pieces of about 8.1 KB (two fill the 16 KB window); guest 2 waits for the gate. */
  async function table() {
    const fx = createWorldGame({ items: 1, itemBytes: 3 * 7_900, pieceBytes: 7_900 });
    const t = await startWorldTable(fx, 3);
    return { fx, t };
  }

  /** Makes the first commit that carries piece `q` of stream 1 to guest 1 fail the way `how` says. */
  function refuse(t: WorldTable, g: string, q: number, how: "stale-epoch" | "lost") {
    let done = false;
    const off = t.rewriteUp(0, (m) => {
      if (done || m.t !== "commit") return undefined;
      const hit = (m.out ?? []).some((e) => {
        const d = unpackNow(e.d) as { k?: string; s?: number; q?: number } | null;
        return e.to === g && d?.k === "ar" && d.s === 1 && d.q === q;
      });
      if (!hit) return undefined;
      done = true;
      return how === "lost" ? null : { ...m, epoch: m.epoch - 1 };
    });
    return { off, done: () => done };
  }

  /** Guest 2 holds its pieces back until `open()`: it is not in the refused commit. */
  function gate(fx: WorldFixture, t: WorldTable) {
    const g2 = idOf(t, 2);
    let opened = false;
    fx.world().override = (seat) => (seat === g2 && !opened ? [] : null);
    return () => {
      opened = true;
    };
  }

  for (const [label, q] of [
    ["the first piece", 1],
    ["the last piece in a full window", 2],
  ] as const) {
    for (const how of ["stale-epoch", "lost"] as const) {
      it(`${label}, ${how === "lost" ? "commit lost" : "refused by the relay"}: the stream restarts, the seat gets everything, other seats stay active`, async () => {
        const { fx, t } = await table();
        const tr = trace(t);
        const g1 = idOf(t, 1);
        const open = gate(fx, t);
        const r = refuse(t, g1, q, how);
        const from = t.clock.now();
        await t.advance(5_000);
        expect(r.done()).toBe(true);
        // The seat's stream restarted (s + 1 at least) and its item arrived whole.
        expect(Math.max(...tr.pieces(g1).map((p) => p.s))).toBeGreaterThanOrEqual(2);
        expect(fx.world().resets).toContain(g1);
        expect(cacheOf(fx, t, 1).items.has("c0")).toBe(true);
        expect(tr.peakWindow(g1)).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
        // The seat that was not in the refused commit kept its stream (no reset) and goes on.
        expect(fx.world().resets).not.toContain(idOf(t, 2));
        expect(tr.snapshots(2, from + 500, from + 4_500)).toBeGreaterThanOrEqual(55);
        open();
        await t.advance(4_000);
        expect(cacheOf(fx, t, 2).items.has("c0")).toBe(true);
        expect(Math.max(...tr.pieces(idOf(t, 2)).map((p) => p.s))).toBe(1);
      });
    }
  }

  it("an error without a seq (a refused kick, a chat send) never resets a stream", async () => {
    const fx = createWorldGame({ items: 60, itemBytes: 6_000, pieceBytes: 6_000 });
    const t = await startWorldTable(fx, 3);
    await t.advance(1_000);
    const resets = fx.world().resets.length;
    for (let k = 0; k < 6; k++) {
      t.sendUp(0, { t: "kick", epoch: t.epoch() as number, peer: "nobody" });
      await t.advance(150);
    }
    await t.advance(1_500);
    expect(fx.world().resets.length).toBe(resets);
    expect(t.sessions[0]?.getSnapshot().status).toBe("connected");
  });
});

// -- R3-M4 ---------------------------------------------------------------------------------------

describe("R3-M4: one backed-up guest costs the others nothing", () => {
  it("a guest whose volatile snapshots are lost (a full socket) stalls only itself while the others keep 15 snapshots a second", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 5);
    const tr = trace(t);
    t.block(3, "down", (m) => m.channel === "volatile"); // what the relay does to one backpressured socket
    t.block(3, "up", isAck);
    const from = t.clock.now();
    await t.advance(6_000);
    for (const i of [1, 2, 4]) {
      expect(tr.snapshots(i, from, from + 6_000)).toBeGreaterThanOrEqual(80);
      expect([...cacheOf(fx, t, i).items].sort()).toEqual(["c0", "c1", "c2"]);
    }
    expect(tr.snapshots(3, from, from + 6_000)).toBe(0);
    expect(tr.peakWindow(idOf(t, 3))).toBeLessThanOrEqual(AREA_WINDOW_BYTES);
  });
});

// -- a reload: the save is the world --------------------------------------------------------------

describe("a reload of a world game", () => {
  it("a save that is really gone is read again, then the owner sees the sheet; the room stays open until the owner taps Leave", async () => {
    for (const status of ["missing", "invalid"] as const) {
      const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
      let reads = 0;
      const t = await startWorldTable(fx, 3, {
        sessionOptions: (i) =>
          i === 0
            ? {
                restore: {
                  load: () => {
                    reads++;
                    return Promise.resolve({ status } as never);
                  },
                },
              }
            : {},
      });
      await t.advance(1_000);
      const worlds = fx.worlds.length;
      const checkpoint = t.savedGame()?.tick as number;
      const heads: number[] = [];
      t.rewriteUp(0, (m) => {
        if (m.t === "commit")
          heads.push((unpackNow(m.state) as { game: { tick: number } }).game.tick);
        return undefined;
      });
      reads = 0;
      await t.reload(0);
      // In the middle of the reads: still loading, no sheet, the room is open.
      await t.advance(WORLD_LOAD_RETRY_MS * 2 + 200);
      expect(reads).toBeGreaterThan(1);
      expect(reads).toBeLessThan(WORLD_LOAD_TRIES);
      expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
      expect(t.sessions[0]?.saveLost()).toBeNull();
      // The reads are used up: the sheet.
      await t.advance(WORLD_LOAD_RETRY_MS * WORLD_LOAD_TRIES);
      expect(reads).toBe(WORLD_LOAD_TRIES);
      expect(t.sessions[0]?.saveLost()).toBe(status);
      const view = t.sessions[0]?.getSnapshot().view;
      expect(view?.loadFailed).toBe(true);
      expect(view?.loadMessage).toBe(WORLD_SAVE_LOST_MESSAGE);
      // The room is not closed by the page itself, however long the sheet is up.
      await t.advance(10_000);
      expect(t.sessions[0]?.getSnapshot().status).toBe("connected");
      expect(t.hub.snapshot().rooms).toHaveLength(1);
      for (const i of [1, 2]) expect(t.sessions[i]?.getSnapshot().closed).toBeNull();
      expect(fx.worlds.length).toBe(worlds); // no world was made, no run started
      expect(t.hostGame()).toBeNull();
      // The reloaded page commits at most the checkpoint's own head (the takeover of a holding
      // page): never a newer one, never one with an empty world.
      expect(heads.every((tick) => tick === checkpoint)).toBe(true);
      // Only the owner's tap closes the room.
      await t.run(t.sessions[0]?.leaveConfirmed() as Promise<unknown>);
      await t.advance(1_500);
      expect(t.hub.snapshot().rooms).toHaveLength(0);
      for (const i of [1, 2]) expect(t.sessions[i]?.getSnapshot().closed).not.toBeNull();
    }
  });

  it("a row that is only late (the old tab's write lands during the reads) is found: the room stays and the world goes on from it", async () => {
    const fx = createWorldGame();
    let envelope: unknown = null;
    let reads = 0;
    let appears = 3; // the third read finds the row
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0
          ? {
              restore: {
                load: () => {
                  reads++;
                  return Promise.resolve(
                    reads < appears
                      ? { status: "missing" }
                      : ({ status: "save", envelope } as never),
                  );
                },
              },
            }
          : {},
    });
    await t.advance(3_000);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const guests = [1, 2].map((i) => idOf(t, i));
    const worlds = fx.worlds.length;
    reads = 0;
    appears = 3;
    await t.reload(0);
    await t.advance(WORLD_LOAD_RETRY_MS * 4);
    expect(reads).toBe(3);
    expect(t.sessions[0]?.saveLost()).toBeNull();
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    expect(fx.worlds.length).toBe(worlds + 1); // a world, built from the row
    expect(t.hub.snapshot().rooms).toHaveLength(1);
    // Both guests kept their seats and the run goes on.
    expect(t.hostGame()?.seats).toEqual(expect.arrayContaining(guests));
    for (const i of [1, 2]) expect(t.sessions[i]?.getSnapshot().closed).toBeNull();
    const tick = t.hostGame()?.tick as number;
    await t.advance(1_000);
    expect(t.hostGame()?.tick as number).toBeGreaterThan(tick);
  });

  it("Retry on the sheet reads once; a row that is there now installs and the room never closed", async () => {
    const fx = createWorldGame();
    let envelope: unknown = null;
    let there = false;
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0
          ? {
              restore: {
                load: () =>
                  Promise.resolve(
                    there
                      ? ({ status: "save", envelope } as never)
                      : { status: "missing" as const },
                  ),
              },
            }
          : {},
    });
    await t.advance(3_000);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    await t.reload(0);
    await t.advance(WORLD_LOAD_RETRY_MS * (WORLD_LOAD_TRIES + 1));
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBe(true);
    there = true;
    t.sessions[0]?.retryLoad();
    await t.advance(1_000);
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    expect(t.sessions[0]?.saveLost()).toBeNull();
    expect(t.hostGame()).not.toBeNull();
    expect(t.hub.snapshot().rooms).toHaveLength(1);
  });

  it("a new world's round is saved at once (the first row): the shell has a capture before any day end, hide or drain", async () => {
    const fx = createWorldGame();
    const captures: RealtimeCapture<Head>[] = [];
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0 ? { onCapture: (c: RealtimeCapture<Head>) => void captures.push(c) } : {},
    });
    await t.advance(300);
    expect(captures).toHaveLength(1);
    expect(captures[0]?.kind).toBe("background");
    expect(captures[0]?.tick).toBeLessThan(10);
    // It is a whole save: the envelope loads.
    const envelope = captures[0]?.toEnvelope({
      worldId: "w",
      name: "W",
      createdAt: 1,
      savedAt: 2,
      revision: 1,
    });
    expect(envelope?.data).toMatchObject({ head: { ticks: expect.any(Number) } });
  });

  it("a saved world is loaded: the world epoch moves, every stream restarts, guests keep their cache and get the items again under the new epoch", async () => {
    const fx = createWorldGame();
    let envelope: unknown = null;
    const t = await startWorldTable(fx, 3, {
      sessionOptions: (i) =>
        i === 0
          ? { restore: { load: () => Promise.resolve({ status: "save", envelope } as never) } }
          : {},
    });
    const tr = trace(t);
    await t.advance(6_000);
    const cap = (await t.run(
      t.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<Head>>,
    )) as RealtimeCapture<Head>;
    envelope = cap.toEnvelope({ worldId: "w", name: "W", createdAt: 1, savedAt: 2, revision: 1 });
    const g1 = idOf(t, 1);
    const cache = cacheOf(fx, t, 1);
    expect(cache.items.size).toBe(3);
    await t.reload(0);
    await t.advance(3_000);
    expect(fx.worlds).toHaveLength(2); // a new world, built from the save
    expect(fx.world().loaded).toMatchObject({ seed: expect.any(Number) });
    expect(t.hostGame()?.worldEpoch).toBe(2);
    expect(cache.items.size).toBe(3); // the cache is kept, last seen
    const later = tr.pieces(g1).filter((p) => (p.d as { we: number }).we === 2);
    expect(later.length).toBeGreaterThan(0);
    // An ack that names the old epoch counts for nothing.
    t.sendRaw(1, "host", rawAck(t, { we: 1, s: (later[0] as Placed).s }) as Json);
    await t.advance(300);
    expect(markerSeen(fx, "raw")).toBe(false);
  });

  it("a term change keeps the world: no second world is made from a head alone, nothing fails, play goes on", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    const t = await startWorldTable(fx, 3);
    await t.advance(1_000);
    const before = t.hostGame()?.tick as number;
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(2_000);
    expect(fx.worlds).toHaveLength(1); // the same world, never rebuilt from a head alone
    expect(t.sessions[0]?.getSnapshot().view?.loadFailed).toBeUndefined();
    expect(t.hostGame()?.tick as number).toBeGreaterThan(before);
  });
});

// -- the worker ----------------------------------------------------------------------------------

describe("the worker's side", () => {
  it("is asked area per seat, answers in its next save with the stream number it was asked under, and tells the world what the cache reported", async () => {
    const fx = createWorldGame({ items: 1, itemBytes: 6_000 });
    const t = await startWorldTable(fx, 2);
    await t.advance(2_000);
    const world = fx.world();
    const g = idOf(t, 1);
    expect(world.areaCalls.some((c) => c.seat === g && c.budget > 0)).toBe(true);
    expect(world.areaCalls.every((c) => c.budget <= 40_000)).toBe(true);
    expect(
      world.acks.some(
        (a) => a.seat === g && (a.news as { installed: string[] }).installed.includes("c0"),
      ),
    ).toBe(true);
  });
});
