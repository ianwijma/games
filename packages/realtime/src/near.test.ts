/**
 * `WorldDef.near` through the whole runtime: every seat gets a value of its own with each snapshot,
 * in its own `s` message, and the board drains it with `frame()`. What is checked is the wire (what
 * a device is sent), not only the frame. The worker's side is in `world.sim.test.ts`.
 */
import type { Json } from "@games/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type FrameSink, Replica } from "./replica";
import { NEAR_BYTES, type RoundState, SNAPSHOT_EVERY } from "./types";
import type { SnapshotMessage } from "./wire";
import {
  createWorldGame,
  type Head,
  startWorldTable,
  type WControls,
  type WorldTable,
  type WSnap,
} from "./world.fixture";

type Snap = SnapshotMessage<WSnap>;

const idOf = (t: WorldTable, i: number) => t.sessions[i]?.getSnapshot().me as string;
const board = (t: WorldTable, i: number) =>
  (t.sessions[i] as WorldTable["sessions"][number]).attach();

/** Every snapshot message: as the owner's page sent it, and as each device was delivered it. */
function listen(t: WorldTable) {
  const up: { to: unknown; m: Snap }[] = [];
  const down: { player: number; k: string; m: Snap }[] = [];
  t.observe(({ direction, player, message }) => {
    const m = message.data as Snap | null;
    if (direction === "down") down.push({ player, k: String(m?.k), m: m as Snap });
    else if (m?.k === "s") up.push({ to: message.to, m });
  });
  return {
    up,
    /** The snapshots delivered to seat `i`, in order. */
    to: (i: number) => down.filter((x) => x.player === i && x.k === "s").map((x) => x.m),
    /** Every kind delivered to seat `i`, in order. */
    kinds: (i: number) => down.filter((x) => x.player === i).map((x) => x.k),
  };
}

/** One snapshot for each snapshot tick: none missing, none twice. */
function expectOnePerTick(list: Snap[]) {
  expect(list.length).toBeGreaterThan(5);
  const first = (list[0] as Snap).t;
  expect(list.map((m) => m.t)).toEqual(list.map((_, i) => first + i * SNAPSHOT_EVERY));
}

/** What `console.error` said about `near`. */
function nearErrors() {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  return () => spy.mock.calls.filter((call) => /\bnear\b/.test(String(call[0])));
}
afterEach(() => {
  vi.restoreAllMocks();
});

describe("near on the wire", () => {
  it("every seat gets its own value and never somebody else's, in one message a tick", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 4);
    const heard = listen(t);
    await t.advance(1_000);
    const ids = [0, 1, 2, 3].map((i) => idOf(t, i));
    for (const i of [1, 2, 3]) {
      const got = heard.to(i);
      expectOnePerTick(got);
      for (const m of got) expect(m.n).toEqual({ for: ids[i], t: m.t });
      for (const other of ids) {
        if (other !== ids[i]) expect(JSON.stringify(got)).not.toContain(other);
      }
      // The shared part is the same for everyone.
      const shared = (list: Snap[]) => list.map(({ n: _n, ...rest }) => rest);
      expect(shared(got)).toEqual(shared(heard.to(1)));
    }
    // Each one was sent to that one id.
    for (const { to, m } of heard.up) expect((m.n as { for: string }).for).toBe(to);
  });

  it("the owner's page gets its own value through the same path, and it is never sent", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 2);
    const heard = listen(t);
    const mine = board(t, 0);
    await t.advance(500);
    const { near, latest } = mine.frame();
    expect(near.length).toBeGreaterThan(5);
    for (const x of near) expect(x.d).toEqual({ for: idOf(t, 0), t: x.tick });
    expect(near.at(-1)).toMatchObject({ tick: latest?.tick, at: latest?.at });
    expect(heard.up.length).toBeGreaterThan(5);
    expect(JSON.stringify(heard.up)).not.toContain(idOf(t, 0));
  });

  it("null for a seat: it gets the normal snapshot, shared with the others that have nothing", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 4);
    const [, one, two, three] = [0, 1, 2, 3].map((i) => idOf(t, i));
    fx.world().nearOverride = (seat) => (seat === three ? undefined : null);
    await t.advance(100);
    const heard = listen(t);
    const boards = [0, 1, 3].map((i) => board(t, i));
    await t.advance(500);
    for (const i of [1, 2]) {
      expectOnePerTick(heard.to(i));
      for (const m of heard.to(i)) expect(Object.keys(m)).not.toContain("n");
    }
    expectOnePerTick(heard.to(3));
    for (const m of heard.to(3)) expect(m.n).toEqual({ for: three, t: m.t });
    // Two sends a tick: one for the two without, one for the seat with.
    expect(heard.up.slice(0, 4).map((x) => x.to)).toEqual([[one, two], three, [one, two], three]);
    const near = boards.map((b) => b.frame().near.length);
    expect(near.slice(0, 2)).toEqual([0, 0]);
    expect(near[2]).toBeGreaterThan(5);
  });

  it("a game without near sends what it always sent: one message to all seats, no key `n`", async () => {
    const fx = createWorldGame();
    const t = await startWorldTable(fx, 3);
    const heard = listen(t);
    const boards = [0, 1].map((i) => board(t, i));
    await t.advance(500);
    expectOnePerTick(heard.up.map((x) => x.m));
    for (const { to, m } of heard.up) {
      expect(to).toEqual([idOf(t, 1), idOf(t, 2)]);
      expect(m).toStrictEqual({
        k: "s",
        r: t.game(0)?.round,
        e: t.epoch(),
        t: m.t,
        a: m.a,
        d: { t: m.t },
      });
      expect(Object.keys(m)).toEqual(["k", "r", "e", "t", "a", "d"]);
    }
    for (const b of boards) expect(b.frame().near).toEqual([]);
  });

  it("the last snapshot of a round carries it", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 2);
    const heard = listen(t);
    await t.advance(300);
    fx.ending.when = true;
    await t.advance(500);
    expect(t.sessions[1]?.getSnapshot().phase).toBe("ended");
    const last = heard.to(1).at(-1) as Snap;
    expect(last.t).toBe(fx.world().ticks);
    expect(last.n).toEqual({ for: idOf(t, 1), t: last.t });
  });
});

describe("near that goes wrong", () => {
  it("too big: reported once, that seat's snapshot arrives without it, the others keep theirs", async () => {
    const errors = nearErrors();
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 3);
    const one = idOf(t, 1);
    let value = "";
    fx.world().nearOverride = (seat) => (seat === one ? value : undefined);
    const phase = async (next: string) => {
      value = next;
      await t.advance(100);
      const heard = listen(t);
      await t.advance(500);
      expectOnePerTick(heard.to(1));
      expectOnePerTick(heard.to(2));
      for (const m of heard.to(2)) expect(m.n).toEqual({ for: idOf(t, 2), t: m.t });
      return heard.to(1);
    };
    // Exactly at the limit, the two quotes included.
    const fits = "x".repeat(NEAR_BYTES - 2);
    for (const m of await phase(fits)) expect(m.n).toBe(fits);
    expect(errors()).toEqual([]);
    for (const m of await phase(`${fits}x`)) expect(Object.keys(m)).not.toContain("n");
    // Bytes count, not characters: this one is half as long.
    for (const m of await phase("é".repeat(NEAR_BYTES / 2))) {
      expect(Object.keys(m)).not.toContain("n");
    }
    expect(errors()).toHaveLength(1);
    expect(String(errors()[0]?.[1])).toContain(`${NEAR_BYTES + 1} bytes for ${one}`);
  });

  it("a near that throws is nothing for that seat: reported once, the round goes on", async () => {
    const errors = nearErrors();
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 3);
    const one = idOf(t, 1);
    fx.world().nearOverride = (seat) => {
      if (seat === one) throw new Error("boom");
      return undefined;
    };
    await t.advance(100);
    const heard = listen(t);
    const before = t.hostGame()?.tick as number;
    await t.advance(2_000);
    expect(t.hostGame()?.tick).toBeGreaterThan(before + 55);
    expect(t.sessions[1]?.getSnapshot().phase).toBe("playing");
    expectOnePerTick(heard.to(1));
    for (const m of heard.to(1)) expect(Object.keys(m)).not.toContain("n");
    for (const m of heard.to(2)) expect(m.n).toEqual({ for: idOf(t, 2), t: m.t });
    expect(errors()).toHaveLength(1);
  });
});

describe("near and who is in the round", () => {
  it("a late joiner gets it only after being let in, a leaver no longer", async () => {
    const fx = createWorldGame({ near: true }, { lateJoin: true });
    const t = await startWorldTable(fx, 2);
    const heard = listen(t);
    const j = await t.addPlayer("Dana");
    const dana = idOf(t, j);
    await t.advance(500);
    expect(heard.to(j)).toEqual([]); // pending: not even computed
    expect(fx.world().nearCalls.some((c) => c.seat === dana)).toBe(false);

    expect(t.sessions[0]?.letIn(dana)).toBe(true);
    await t.advance(1_000);
    const got = heard.to(j);
    expectOnePerTick(got);
    for (const m of got) expect(m.n).toEqual({ for: dana, t: m.t });
    const kinds = heard.kinds(j);
    expect(kinds.indexOf("f")).toBeGreaterThanOrEqual(0);
    expect(kinds.indexOf("f")).toBeLessThan(kinds.indexOf("s")); // its full game came first
    expect(t.sessions[j]?.attach().frame().game?.seats).toContain(dana);

    await t.run(t.sessions[j]?.leaveConfirmed() as Promise<void>);
    await t.advance(100);
    const calls = fx.world().nearCalls.length;
    const sent = heard.up.length;
    await t.advance(500);
    expect(fx.world().nearCalls.length).toBeGreaterThan(calls);
    expect(
      fx
        .world()
        .nearCalls.slice(calls)
        .some((c) => c.seat === dana),
    ).toBe(false);
    expect(JSON.stringify(heard.up.slice(sent))).not.toContain(dana);
    // The one who stayed goes on as before.
    expectOnePerTick(heard.to(1).slice(-6));
  });

  it("a seat that dropped gets it again once it is back", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 3);
    const one = idOf(t, 1);
    await t.disconnect(1);
    await t.advance(100);
    const calls = fx.world().nearCalls.length;
    await t.advance(500);
    const away = fx.world().nearCalls.slice(calls);
    expect(away.length).toBeGreaterThan(5);
    expect(away.some((c) => c.seat === one)).toBe(false);
    await t.reconnect(1);
    await t.advance(500);
    const mine = board(t, 1);
    await t.advance(300);
    const { near } = mine.frame();
    expect(near.length).toBeGreaterThan(2);
    for (const x of near) expect(x.d).toEqual({ for: one, t: x.tick });
  });
});

describe("near in the frame", () => {
  it("is drained once for each board, oldest first, also when several came between two frames", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 2);
    const a = board(t, 1);
    const b = board(t, 1);
    await t.ticks(2 * SNAPSHOT_EVERY);
    const first = a.frame().near;
    expect(first.length).toBeGreaterThanOrEqual(2);
    expect(first.map((x) => x.tick)).toEqual(
      first.map((_, i) => (first[0] as { tick: number }).tick + i * SNAPSHOT_EVERY),
    );
    const at = first.map((x) => x.at);
    expect(at).toEqual([...at].sort((x, y) => x - y));
    expect(a.frame().near).toEqual([]);
    expect(b.frame().near).toEqual(first); // the other board has its own
    await t.ticks(SNAPSHOT_EVERY);
    const next = a.frame().near;
    expect(next.length).toBeGreaterThanOrEqual(1);
    expect(next[0]?.tick).toBe((first.at(-1) as { tick: number }).tick + SNAPSHOT_EVERY);
  });

  it("nothing of the old round is left in a new one", async () => {
    const fx = createWorldGame({ near: true });
    const t = await startWorldTable(fx, 2);
    const mine = board(t, 1); // never drained before the new round
    await t.advance(1_500);
    await t.backToLobby();
    await t.start();
    await t.advance(300);
    const { near, latest } = mine.frame();
    expect(near.length).toBeGreaterThan(2);
    expect(latest?.tick).toBeLessThan(20);
    for (const x of near) expect(x.tick).toBeLessThanOrEqual(latest?.tick as number);
  });

  it("an older snapshot, or one of another seating, delivers nothing", async () => {
    const fx = createWorldGame({ near: true }, { lateJoin: true });
    const t = await startWorldTable(fx, 2);
    await t.advance(500);
    const mine = board(t, 1);
    const raw = (over: Record<string, Json>) =>
      t.sendRaw(0, idOf(t, 1), {
        k: "s",
        r: t.game(1)?.round as number,
        e: t.epoch(),
        a: [0, 0],
        sg: 0,
        d: { t: 0 },
        n: "raw",
        t: 100_000,
        ...over,
      });
    raw({ t: 2 });
    raw({ sg: 7 });
    await t.settle();
    expect(mine.frame().near.filter((x) => x.d === "raw")).toEqual([]);
    raw({});
    await t.settle();
    expect(mine.frame().near.filter((x) => x.d === "raw")).toHaveLength(1); // the same one, in order
  });
});

describe("the replica's near queue", () => {
  const round = (): RoundState<Head> => ({
    f: 1,
    round: 1,
    tick: 0,
    rng: 1,
    seats: ["a", "b"],
    game: { ticks: 0, pad: "" },
    batch: 0,
    acts: {},
  });
  function make() {
    const replica = new Replica<Head, WControls, WSnap, string>(createWorldGame().game);
    const sink: FrameSink = { events: [], near: [], restored: false };
    replica.sinks.add(sink);
    replica.install(round(), false);
    const snap = (t: number, n?: Json) =>
      replica.snapshot(
        { k: "s", r: 1, e: 1, t, a: [0, 0], d: { t }, ...(n !== undefined && { n }) },
        t * 10,
      );
    const near = () => replica.frame(sink, 0, 1, true).near;
    return { replica, snap, near };
  }

  it("passes any JSON on as it came, with the tick and the time it arrived", () => {
    const { snap, near } = make();
    const values: Json[] = [0, "", false, null, [], {}, { deep: [1, { x: null }] }];
    values.forEach((n, i) => {
      snap(i + 1, n);
    });
    expect(near()).toEqual(values.map((d, i) => ({ tick: i + 1, at: (i + 1) * 10, d })));
    snap(50);
    expect(near()).toEqual([]); // a snapshot without one
  });

  it("a snapshot that is not newer delivers nothing", () => {
    const { snap, near } = make();
    expect(snap(4, "a")).toBe(true);
    expect(snap(4, "again")).toBe(false);
    expect(snap(2, "late")).toBe(false);
    expect(near().map((x) => x.d)).toEqual(["a"]);
  });

  it("a board that does not draw keeps the newest 30", () => {
    const { snap, near } = make();
    for (let t = 1; t <= 100; t++) snap(t, t);
    expect(near().map((x) => x.d)).toEqual(Array.from({ length: 30 }, (_, i) => 71 + i));
  });

  it("a full game, a lost link and `clear` drop what was not drained", () => {
    const { replica, snap, near } = make();
    snap(1, "old");
    replica.install(round(), true);
    expect(near()).toEqual([]);
    snap(1, "old");
    replica.clearPrediction();
    expect(near()).toEqual([]);
    snap(2, "old");
    replica.clear();
    expect(near()).toEqual([]);
  });
});
