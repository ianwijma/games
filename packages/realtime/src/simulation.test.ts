import { GameError } from "@games/game";
import { type Clock, createFakeClock } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { defineRealtimeGame, MAX_AHEAD_TICKS, type RoundState, TICK_MS } from "./types";
import type { PageToSim, SimToPage } from "./worker";
import { inProcessSimulation } from "./worker";
import { createWorldGame, type Head, type WConfig } from "./world.fixture";

// -- a small dummy game ------------------------------------------------------

interface S {
  x: number[];
  noise: number;
  total: number;
  alive: string[];
  gone: string[];
  endAt: number;
}
type C = { dx: number };
type A = { type: "add"; v: number };

const dummy = defineRealtimeGame<S, C, A, { endAt?: number }, { x: number[] }, string>({
  id: "dummy",
  version: 1,
  minPlayers: 1,
  maxPlayers: 4,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as C)?.dx === "number" ? (raw as C) : null),
  parseAction(raw) {
    const a = raw as A;
    if (a?.type !== "add" || typeof a.v !== "number") throw new GameError("bad action");
    return a;
  },
  setup: ({ players, config, random }) => ({
    x: players.map(() => 0),
    noise: random.int(1000),
    total: 0,
    alive: players.map((p) => p.id),
    gone: [],
    endAt: config.endAt ?? 0,
  }),
  createScratch: () => null,
  tick(state, _scratch, inputs, ctx) {
    inputs.forEach((input, i) => {
      state.x[i] = (state.x[i] as number) + input.controls.dx;
    });
    state.noise += ctx.random.int(100);
    if (ctx.tick % 10 === 0) ctx.emit(`t${ctx.tick}`);
  },
  action(state, _scratch, _actor, action) {
    if (action.v < 0) throw new GameError("negative");
    state.total += action.v;
  },
  playerGone(state, _scratch, player) {
    state.alive = state.alive.filter((p) => p !== player);
    state.gone.push(player);
  },
  result(state) {
    const over = state.alive.length <= 1 && state.gone.length > 0;
    if (!over && !(state.endAt > 0 && state.total >= state.endAt)) return null;
    return { winner: state.alive[0] ?? null, placements: [...state.alive, ...state.gone] };
  },
  snapshot: (state) => ({ x: [...state.x] }),
  applyEvent() {},
});

// -- harness -----------------------------------------------------------------

function make(options: { confirm?: boolean; clock?: Clock } = {}) {
  const fake = createFakeClock(5_000);
  const clock = options.clock ?? fake;
  const port = inProcessSimulation(dummy, { clock });
  const out: SimToPage[] = [];
  let tick = 0;
  port.listen((m) => {
    out.push(m);
    if (m.t === "save" && options.confirm !== false) {
      port.post({ t: "confirmed", tick: (m.state as RoundState<unknown>).tick });
    }
    if (m.t === "snapshot") tick = m.tick;
  });
  const start = (players = ["a", "b"], config: unknown = {}, seed = 7) =>
    port.post({
      t: "start",
      sim: 1,
      players: players.map((id) => ({ id, name: id })),
      config,
      seed,
      round: 3,
      offset: 0,
    });
  const full = (): RoundState<S> => {
    port.post({ t: "full" });
    const m = [...out].reverse().find((o) => o.t === "full");
    return (m as { state: RoundState<S> }).state;
  };
  const of = <T extends SimToPage["t"]>(t: T) =>
    out.filter((m): m is Extract<SimToPage, { t: T }> => m.t === t);
  return { fake, clock, port, out, start, full, of, lastSnapshotTick: () => tick };
}

const controls = (player: string, n: number, at: number, dx: number): PageToSim => ({
  t: "controls",
  player,
  n,
  at,
  controls: { dx },
});

/** Feeds controls every tick for `ticks` ticks of a fake clock. */
function drive(h: ReturnType<typeof make>, ticks: number, from = 0) {
  for (let i = 0; i < ticks; i++) {
    h.port.post(controls("a", from + i + 1, h.fake.now(), 1));
    h.fake.advance(TICK_MS);
  }
}

// -- 2B design repro -----------------------------------------------------------

describe("2B design repro", () => {
  it("an action above the stored mark is applied even when its effect is already in the state", () => {
    // R3-B3: the state already holds the effect of action 7 (total 5), but the stored mark is 6.
    const h = make();
    const saved: RoundState<S> = {
      f: 1,
      round: 3,
      tick: 40,
      rng: 1,
      seats: ["a", "b"],
      game: { x: [0, 0], noise: 0, total: 5, alive: ["a", "b"], gone: [], endAt: 0 },
      batch: 0,
      acts: { a: { n: 6, ok: true } },
    };
    h.port.post({ t: "load", sim: 2, state: saved, offset: 0, missing: [] });
    const act = (n: number): PageToSim => ({
      t: "action",
      player: "a",
      n,
      action: { type: "add", v: 5 },
    });
    h.port.post(act(7));
    let state = h.full();
    expect(state.game.total).toBe(10); // applied on top of the effect that was already there
    expect(state.acts.a).toEqual({ n: 7, ok: true });
    h.port.post(act(7));
    state = h.full();
    expect(state.game.total).toBe(10); // the repeat only replays the stored verdict
    h.port.post(act(5));
    state = h.full();
    expect(state.game.total).toBe(10); // below the mark: ignored
    expect(state.acts.a).toEqual({ n: 7, ok: true });
    expect(h.of("batch").flatMap((b) => b.verdicts)).toEqual([
      { p: "a", n: 7, ok: true },
      { p: "a", n: 7, ok: true },
    ]);
  });
});

// -- tests -------------------------------------------------------------------

describe("realtime simulation", () => {
  it("ticks 30 times a second and sends a snapshot every second tick", () => {
    const h = make();
    h.start();
    h.fake.advance(1000);
    expect(h.full().tick).toBe(30);
    expect(h.of("snapshot")).toHaveLength(15);
    expect(h.of("snapshot").at(-1)?.tick).toBe(30);
    expect(h.of("batch").every((b, i) => b.b === i + 1)).toBe(true);
    expect(h.of("batch")[0]?.events[0]).toEqual([10, "t10"]);
  });

  it("is deterministic, also across save and restore", () => {
    const a = make();
    a.start();
    drive(a, 60);
    const whole = a.full();

    const b = make();
    b.start();
    drive(b, 30);
    const saved = b.of("save").at(-1)?.state as RoundState<S>;
    const mid = b.full();
    expect(mid.tick).toBe(30);

    const c = make();
    c.port.post({ t: "load", sim: 2, state: mid, offset: 0 });
    drive(c, 30, 30);
    const restored = c.full();
    expect(restored.game).toEqual(whole.game);
    expect(restored.rng).toBe(whole.rng);
    expect(restored.tick).toBe(60);
    expect(saved.tick).toBe(28);
    expect(JSON.parse(JSON.stringify(saved))).toEqual(saved);
  });

  it("catches up at most 5 ticks after a stall and drops the rest", () => {
    let now = 0;
    let pending: (() => void) | null = null;
    const manual: Clock = {
      now: () => now,
      setTimer: (fn) => {
        pending = fn;
        return 1;
      },
      clearTimer: () => {
        pending = null;
      },
    };
    const h = make({ clock: manual });
    h.start();
    now += 1000;
    (pending as (() => void) | null)?.();
    expect(h.full().tick).toBe(5);
    now += TICK_MS + 1;
    (pending as (() => void) | null)?.();
    expect(h.full().tick).toBe(6);
  });

  it("ends held controls within 250 ms when the stop sample is lost", () => {
    const h = make();
    h.start();
    h.port.post(controls("a", 1, h.fake.now(), 1));
    h.fake.advance(1000);
    const x = h.full().game.x[0] as number;
    expect(x).toBeGreaterThanOrEqual(7);
    expect(x).toBeLessThanOrEqual(8);
  });

  it("ignores duplicate and older controls and acks the newest", () => {
    const h = make();
    h.start();
    h.port.post(controls("a", 2, h.fake.now(), 5));
    h.port.post(controls("a", 2, h.fake.now(), 9));
    h.port.post(controls("a", 1, h.fake.now(), 7));
    h.port.post({ t: "controls", player: "a", n: 3, at: h.fake.now(), controls: { nope: 1 } });
    h.fake.advance(TICK_MS * 2);
    expect(h.full().game.x[0]).toBe(10);
    expect(h.of("snapshot")[0]?.acks).toEqual([2, 0]);
  });

  it("applies an action once, answers repeats with the stored verdict and stores refusals", () => {
    const h = make();
    h.start();
    const act = (n: number, v: number): PageToSim => ({
      t: "action",
      player: "a",
      n,
      action: { type: "add", v },
    });
    h.port.post(act(1, 5));
    h.port.post(act(1, 5));
    h.port.post(act(2, -1));
    h.port.post(act(2, -1));
    h.port.post(act(5, 2));
    h.port.post(act(3, 100));
    const state = h.full();
    expect(state.game.total).toBe(7);
    expect(state.acts.a).toEqual({ n: 5, ok: true });
    const verdicts = h.of("batch").flatMap((b) => b.verdicts);
    expect(verdicts).toEqual([
      { p: "a", n: 1, ok: true },
      { p: "a", n: 1, ok: true },
      { p: "a", n: 2, ok: false, m: "negative" },
      { p: "a", n: 2, ok: false, m: "negative" },
      { p: "a", n: 5, ok: true },
    ]);
  });

  it("pauses MAX_AHEAD_TICKS past the last confirmed save and resumes without a hidden gap", () => {
    const h = make({ confirm: false });
    h.start();
    h.fake.advance(2000);
    expect(h.full().tick).toBe(MAX_AHEAD_TICKS);
    expect(h.of("waiting")).toHaveLength(1);
    h.port.post({ t: "confirmed", tick: 14 });
    h.fake.advance(100);
    const tick = h.full().tick;
    expect(tick).toBeGreaterThanOrEqual(17);
    expect(tick).toBeLessThanOrEqual(19);
  });

  it("knocks out every missing seat on restore before checking the result", () => {
    const h = make();
    h.start(["a", "b", "c"]);
    const saved = h.full();
    const r = make();
    r.port.post({ t: "load", sim: 2, state: saved, offset: 0, missing: ["b", "c", "c"] });
    const over = r.of("over");
    expect(over).toHaveLength(1);
    expect(over[0]?.result).toEqual({ winner: "a", placements: ["a", "b", "c"] });
    expect((over[0] as { state: RoundState<S> }).state.game.gone).toEqual(["b", "c"]);
    r.fake.advance(500);
    expect(r.of("snapshot")).toHaveLength(0);
  });

  it("ends the loop when the rules set a result and knocks a leaver out once", () => {
    const h = make();
    h.start(["a", "b"], { endAt: 5 });
    h.fake.advance(100);
    h.port.post({ t: "action", player: "a", n: 1, action: { type: "add", v: 5 } });
    const over = h.of("over");
    expect(over).toHaveLength(1);
    const ticks = h.full().tick;
    h.fake.advance(1000);
    expect(h.full().tick).toBe(ticks);
    expect(h.of("over")).toHaveLength(1);
    expect(h.of("snapshot").at(-1)?.tick).toBe(ticks);

    const g = make();
    g.start(["a", "b", "c"]);
    g.port.post({ t: "gone", player: "c" });
    g.port.post({ t: "gone", player: "c" });
    expect(g.full().game.gone).toEqual(["c"]);
  });

  it("5: all missing seats go through one playersGone call when the game has it", () => {
    const calls: string[][] = [];
    const batch = {
      ...dummy,
      playersGone(state: S, _scratch: unknown, players: readonly string[]) {
        calls.push([...players]);
        for (const p of players) {
          state.alive = state.alive.filter((a) => a !== p);
          state.gone.push(p);
        }
      },
    } as typeof dummy;
    const fake = createFakeClock(5_000);
    const port = inProcessSimulation(batch, { clock: fake });
    port.listen(() => {});
    const saved: RoundState<S> = {
      f: 1,
      round: 3,
      tick: 40,
      rng: 1,
      seats: ["a", "b", "c"],
      game: { x: [0, 0, 0], noise: 0, total: 0, alive: ["a", "b", "c"], gone: [], endAt: 0 },
      batch: 0,
      acts: {},
    };
    port.post({ t: "load", sim: 2, state: saved, offset: 0, missing: ["c", "b", "b", "zz"] });
    expect(calls).toEqual([["c", "b"]]);
  });

  it("7: a firing sample older than the hold time does not reach the tick", () => {
    const seen: number[] = [];
    const spy = {
      ...dummy,
      tick(state: S, scratch: unknown, inputs: readonly { shots: unknown[] }[], ctx: unknown) {
        seen.push(inputs[0]?.shots.length ?? 0);
        (dummy.tick as (...a: unknown[]) => void)(state, scratch, inputs, ctx);
      },
    } as typeof dummy;
    const fake = createFakeClock(5_000);
    const port = inProcessSimulation(spy, { clock: fake });
    port.listen((m) => {
      if (m.t === "save")
        port.post({ t: "confirmed", tick: (m.state as RoundState<unknown>).tick });
    });
    port.post({
      t: "start",
      sim: 1,
      players: [{ id: "a", name: "a" }],
      config: {},
      seed: 7,
      round: 3,
      offset: 0,
    });
    const shot = { x: 0, y: 0, aim: 0, from: 1, to: 2, frac: 0 };
    // Sampled 1 s ago, arriving only now: stale.
    port.post({ ...controls("a", 1, fake.now() - 1000, 1), shot } as PageToSim);
    fake.advance(TICK_MS * 2);
    expect(seen.every((n) => n === 0)).toBe(true);
    // A fresh one goes through once.
    port.post({ ...controls("a", 2, fake.now(), 1), shot } as PageToSim);
    fake.advance(TICK_MS * 2);
    expect(seen.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it("10: a fresh neutral sample does not revive an expired shot that arrived before it", () => {
    const seen: number[] = [];
    const spy = {
      ...dummy,
      tick(state: S, scratch: unknown, inputs: readonly { shots: unknown[] }[], ctx: unknown) {
        seen.push(inputs[0]?.shots.length ?? 0);
        (dummy.tick as (...a: unknown[]) => void)(state, scratch, inputs, ctx);
      },
    } as typeof dummy;
    const fake = createFakeClock(5_000);
    const port = inProcessSimulation(spy, { clock: fake });
    port.listen((m) => {
      if (m.t === "save")
        port.post({ t: "confirmed", tick: (m.state as RoundState<unknown>).tick });
    });
    port.post({
      t: "start",
      sim: 1,
      players: [{ id: "a", name: "a" }],
      config: {},
      seed: 7,
      round: 3,
      offset: 0,
    });
    const shot = { x: 0, y: 0, aim: 0, from: 1, to: 2, frac: 0 };
    // Both reach the host before the next tick: a stale "fire" (sampled 1 s ago) and a fresh
    // neutral one. Only the shot's own sample time decides whether it is still valid.
    port.post({ ...controls("a", 1, fake.now() - 1000, 1), shot } as PageToSim);
    port.post(controls("a", 2, fake.now(), 0));
    fake.advance(TICK_MS * 2);
    expect(seen.reduce((a, b) => a + b, 0)).toBe(0);
    // A fresh shot followed by a fresh neutral sample still fires once.
    port.post({ ...controls("a", 3, fake.now(), 1), shot } as PageToSim);
    port.post(controls("a", 4, fake.now(), 0));
    fake.advance(TICK_MS * 2);
    expect(seen.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

// -- 2C: the retained world (hold, rebind, unhold) ---------------------------------

/** The head a `captured` message carries (it must be there). */
const headOf = (message: SimToPage | undefined) =>
  (message as Extract<SimToPage, { t: "captured" }>).state as RoundState<Head>;

function makeWorld(options: { late?: boolean; confirm?: boolean; config?: Partial<WConfig> } = {}) {
  const fx = createWorldGame(options.config);
  const game = options.late ? { ...fx.game, lateJoin: true as const } : fx.game;
  const fake = createFakeClock(5_000);
  const port = inProcessSimulation(game, { clock: fake });
  const out: SimToPage[] = [];
  port.listen((m) => {
    out.push(m);
    if (m.t === "save" && options.confirm !== false) {
      port.post({ t: "confirmed", tick: (m.state as RoundState<unknown>).tick });
    }
  });
  const seats = ["a", "b", "c"];
  port.post({
    t: "load",
    sim: 1,
    state: {
      f: 1,
      round: 3,
      tick: 0,
      rng: 9,
      seats,
      ...(options.late && { seatGen: 0 }),
      game: { ticks: 0, pad: "" },
      batch: 0,
      acts: {},
      worldEpoch: 1,
    },
    offset: 0,
    config: fx.config,
    world: { seed: 11, save: null },
  });
  const of = <T extends SimToPage["t"]>(t: T) =>
    out.filter((m): m is Extract<SimToPage, { t: T }> => m.t === t);
  const tick = () => fx.world().ticks;
  const run = (ticks: number) => fake.advance(ticks * TICK_MS + 1);
  return { fx, port, fake, out, of, tick, run };
}

describe("2C world lifetime: hold, rebind, unhold", () => {
  it("hold: no tick runs, the timer is cancelled, nothing is posted, a retried action gets its stored answer after the resume", () => {
    const h = makeWorld();
    h.run(8);
    h.port.post({ t: "action", player: "a", n: 1, action: { type: "noop" } });
    h.port.post({ t: "hold" });
    const posted = h.out.length;
    const ticks = h.tick();
    h.run(30);
    expect(h.tick()).toBe(ticks);
    expect(h.out.length).toBe(posted);
    // Held: an action is not applied and gets no verdict (the guest asks again).
    h.port.post({ t: "action", player: "b", n: 1, action: { type: "noop" } });
    expect(h.out.length).toBe(posted);
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    const cap = h.of("captured")[0];
    h.port.post({ t: "unhold", sim: 2, tick: headOf(cap).tick });
    h.out.length = 0;
    // Its own verdict was stored before the hold: the retry is answered, not applied twice.
    h.port.post({ t: "action", player: "a", n: 1, action: { type: "noop" } });
    h.run(8);
    const verdicts = h.of("batch").flatMap((b) => b.verdicts);
    expect(verdicts.filter((v) => v.p === "a" && v.n === 1)).toHaveLength(1);
  });

  it("`confirmed` raises confirmedTick but never unpauses a held run", () => {
    const h = makeWorld({ confirm: false });
    h.run(60);
    const reached = h.tick();
    expect(reached).toBeLessThanOrEqual(MAX_AHEAD_TICKS + 7); // paused at the ahead limit
    h.port.post({ t: "hold" });
    h.port.post({ t: "confirmed", tick: reached });
    h.run(30);
    expect(h.tick()).toBe(reached);
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    h.port.post({ t: "unhold", sim: 2, tick: reached });
    h.run(10);
    expect(h.tick()).toBeGreaterThan(reached); // the resume sets confirmedTick: it runs again
  });

  it("rebind answers one `captured` under the new sim with the head at the held tick, worldEpoch + 1; only while held", () => {
    const h = makeWorld();
    h.run(10);
    // Not held: ignored.
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    expect(h.of("captured")).toHaveLength(0);
    h.port.post({ t: "hold" });
    const at = h.tick();
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    const [cap, ...rest] = h.of("captured");
    expect(rest).toHaveLength(0);
    expect(cap).toMatchObject({ sim: 2 });
    expect(cap?.id).toBeUndefined();
    expect(headOf(cap).tick).toBe(at);
    expect(headOf(cap).worldEpoch).toBe(2);
    expect(typeof cap?.bytes).toBe("number");
    // A stale id is ignored; a newer one binds again (a refused capture): + 1 again.
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    h.port.post({ t: "rebind", sim: 1, missing: [], offset: 0 });
    expect(h.of("captured")).toHaveLength(1);
    h.port.post({ t: "rebind", sim: 3, missing: [], offset: 0 });
    expect(headOf(h.of("captured")[1]).worldEpoch).toBe(3);
    expect(h.of("captured")[1]?.sim).toBe(3);
  });

  it("rebind clears every seat's held input; the world is untouched", () => {
    const h = makeWorld();
    h.port.post({ t: "controls", player: "a", n: 7, at: 5_000, controls: { dx: 1 } });
    h.run(8);
    h.port.post({ t: "hold" });
    const belt = h.fx.world().belt;
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    expect(h.fx.world().belt).toBe(belt);
    h.port.post({ t: "unhold", sim: 2, tick: headOf(h.of("captured")[0]).tick });
    h.out.length = 0;
    h.run(10);
    const snap = h.of("snapshot")[0];
    expect(snap?.acks).toEqual([0, 0, 0]); // lastN: no old input survives
  });

  it("rebind of a lateJoin round: missing seats depart (seatGen + 1 each), seats and seatGen come from the given head", () => {
    const h = makeWorld({ late: true });
    h.run(8);
    h.port.post({ t: "hold" });
    h.port.post({
      t: "rebind",
      sim: 2,
      missing: ["c"],
      offset: 0,
      seats: ["a", "b", "c"],
      seatGen: 4,
    });
    const state = h.of("captured")[0]?.state as RoundState<Head>;
    expect(state.seats).toEqual(["a", "b"]);
    expect(state.seatGen).toBe(5);
    expect(state.worldEpoch).toBe(2);
    // The next rebind takes the head's seats again, whatever the worker held.
    h.port.post({
      t: "rebind",
      sim: 3,
      missing: [],
      offset: 0,
      seats: ["a", "b", "c"],
      seatGen: 4,
    });
    const again = h.of("captured")[1]?.state as RoundState<Head>;
    expect(again.seats).toEqual(["a", "b", "c"]);
    expect(again.seatGen).toBe(4);
  });

  it("unhold guards: a stale sim and a wrong tick are ignored, a duplicate does nothing", () => {
    const h = makeWorld();
    h.run(8);
    h.port.post({ t: "hold" });
    h.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    const tick = headOf(h.of("captured")[0]).tick;
    h.port.post({ t: "unhold", sim: 1, tick });
    h.port.post({ t: "unhold", sim: 2, tick: tick + 1 });
    h.run(20);
    expect(h.tick()).toBe(tick);
    h.port.post({ t: "unhold", sim: 2, tick });
    h.run(20);
    expect(h.tick()).toBeGreaterThan(tick);
    const now = h.tick();
    h.port.post({ t: "unhold", sim: 2, tick });
    h.run(5);
    expect(h.tick()).toBeGreaterThanOrEqual(now + 4); // still running
  });

  it("2B's resume does not clear hostHeld, and unhold does not clear a capture pause", () => {
    // A capture pause, then a host hold: resume leaves the hold.
    const a = makeWorld();
    a.run(8);
    a.port.post({ t: "capture", id: 1, pause: true });
    a.port.post({ t: "hold" });
    a.port.post({ t: "resume" });
    const at = a.tick();
    a.run(20);
    expect(a.tick()).toBe(at);
    a.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    a.port.post({ t: "unhold", sim: 2, tick: at });
    a.run(20);
    expect(a.tick()).toBeGreaterThan(at);

    // A host hold under a capture pause: unhold leaves the pause, resume ends it.
    const b = makeWorld();
    b.run(8);
    b.port.post({ t: "hold" });
    b.port.post({ t: "capture", id: 1, pause: true });
    b.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    const tick = b.tick();
    b.port.post({ t: "unhold", sim: 2, tick });
    b.run(20);
    expect(b.tick()).toBe(tick);
    b.port.post({ t: "resume" });
    b.run(20);
    expect(b.tick()).toBeGreaterThan(tick);
  });

  it("`hidden` is a flag of its own: no tick while set, showing re-anchors without catch-up, and hold, capture pause and hidden clear independently", () => {
    const h = makeWorld();
    h.run(8);
    h.port.post({ t: "hidden", hidden: true });
    const at = h.tick();
    h.run(40);
    expect(h.tick()).toBe(at);
    // The held time is not caught up: showing goes on at the normal pace.
    h.port.post({ t: "hidden", hidden: false });
    h.run(10);
    expect(h.tick()).toBeGreaterThanOrEqual(at + 8);
    expect(h.tick()).toBeLessThanOrEqual(at + 12);

    // hidden under a host hold: showing leaves the hold, unhold leaves nothing running while hidden.
    const a = makeWorld();
    a.run(8);
    a.port.post({ t: "hidden", hidden: true });
    a.port.post({ t: "hold" });
    a.port.post({ t: "hidden", hidden: false });
    const heldAt = a.tick();
    a.run(20);
    expect(a.tick()).toBe(heldAt);
    a.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    a.port.post({ t: "unhold", sim: 2, tick: heldAt });
    a.run(20);
    expect(a.tick()).toBeGreaterThan(heldAt);

    // unhold does not clear hidden; a capture pause and resume do not either.
    const b = makeWorld();
    b.run(8);
    b.port.post({ t: "hold" });
    b.port.post({ t: "hidden", hidden: true });
    b.port.post({ t: "rebind", sim: 2, missing: [], offset: 0 });
    const tick = b.tick();
    b.port.post({ t: "unhold", sim: 2, tick });
    b.run(20);
    expect(b.tick()).toBe(tick);
    b.port.post({ t: "capture", id: 1, pause: true });
    b.port.post({ t: "resume" });
    b.run(20);
    expect(b.tick()).toBe(tick);
    b.port.post({ t: "hidden", hidden: false });
    b.run(20);
    expect(b.tick()).toBeGreaterThan(tick);

    // hidden does not clear a capture pause.
    const c = makeWorld();
    c.run(8);
    c.port.post({ t: "capture", id: 1, pause: true });
    c.port.post({ t: "hidden", hidden: true });
    c.port.post({ t: "hidden", hidden: false });
    const paused = c.tick();
    c.run(20);
    expect(c.tick()).toBe(paused);
    c.port.post({ t: "resume" });
    c.run(20);
    expect(c.tick()).toBeGreaterThan(paused);
  });

  it("a disk capture while held answers with the held tick's head and world, under the id it was asked with", () => {
    const h = makeWorld();
    h.run(12);
    h.port.post({ t: "hold" });
    h.port.post({ t: "capture", id: 9, pause: false });
    const cap = h.of("captured").find((c) => c.id === 9);
    expect(headOf(cap).tick).toBe(h.tick());
    expect(cap?.save).toMatchObject({ ticks: h.tick(), belt: h.fx.world().belt });
  });
});
