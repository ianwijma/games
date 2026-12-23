/**
 * Host tools (test tools): `@tools` actions applied in the simulation, notes in chat, resync, the
 * tool tick, and the worker that waits for the tool code.
 */
import { GameError } from "@games/game";
import { createFakeClock } from "@games/relay-core";
import { describe, expect, it, vi } from "vitest";
import { createRealtimeTable, type RealtimeTable } from "./testing";
import {
  type AnyHostTools,
  defineHostTools,
  defineRealtimeGame,
  type RoundState,
  TICK_MS,
  TICK_RATE,
  TOOL_CALLS_PER_SECOND,
} from "./types";
import {
  inProcessSimulation,
  type PageToSim,
  runRealtimeWorker,
  type SimToPage,
  type WorkerScope,
} from "./worker";

// -- a small game and its tools -------------------------------------------------------

interface S {
  n: number;
  seen: number;
  extra?: number;
}
type A = { type: "noop" };
type Ctl = { dx: number };
type Cfg = Record<string, never>;
type Snap = { n: number };

const game = defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
  id: "tools-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
  parseAction(raw) {
    // A game that would take `@tools` here must never see it.
    if ((raw as A)?.type !== "noop") throw new GameError("bad action");
    return raw as A;
  },
  setup: () => ({ n: 0, seen: 0 }),
  createScratch: () => null,
  tick() {},
  action(state) {
    state.n += 1000;
  },
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ n: state.n }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
});

const tools = defineHostTools<S, string, null>({
  apply(state, _scratch, actor, id, args) {
    if (id === "give") {
      const v = (args as { v?: unknown } | null)?.v;
      if (typeof v !== "number") throw new GameError("Pick an amount");
      state.n += v;
      return { note: `${actor} gave themselves ${v}` };
    }
    if (id === "shape") {
      state.extra = 7;
      return { note: null, resync: true };
    }
    if (id === "quiet") {
      state.extra = 9; // a change no event, snapshot or resync carries
      return { note: null };
    }
    throw new GameError("Unknown tool");
  },
  tick(state) {
    state.seen++;
  },
});

const throwing = defineHostTools<S, string, null>({
  apply: () => ({ note: null }),
  tick(state) {
    state.seen++;
    if (state.seen === 3) throw new Error("boom");
  },
});

// -- through a table ----------------------------------------------------------------------

type Table = RealtimeTable<S, Ctl, A, Cfg, Snap, string>;
const make = (withTools: AnyHostTools | null = tools) =>
  createRealtimeTable(game, { players: 3, seed: 5, ...(withTools && { tools: withTools }) });
const lines = (t: Table, i: number) =>
  (t.sessions[i] as Table["sessions"][number]).chat.getSnapshot();

describe("host tools: a table", () => {
  it("refuses @tools when the host has no tool code, and the game never sees it", async () => {
    const t = await make(null);
    await t.start();
    expect(t.hostGame()?.tools).toBeUndefined();
    const answer = await t.tool(1, "give", { v: 5 });
    expect(answer).toEqual({ outcome: "refused", message: "invalid action" });
    expect(t.hostGame()?.game.n).toBe(0);
    expect(lines(t, 0)).toHaveLength(0);
  });

  it("applies a call in a tools round and announces it to everyone", async () => {
    const t = await make();
    await t.start();
    expect(t.hostGame()?.tools).toBe(true);
    for (const i of [0, 1, 2]) expect(t.game(i)?.tools).toBe(true);
    expect(await t.tool(1, "give", { v: 5 })).toEqual({ outcome: "accepted" });
    expect(t.hostGame()?.game.n).toBe(5);
    await t.ticks(5);
    const bo = t.sessions[1]?.getSnapshot().me;
    for (const i of [0, 1, 2]) {
      expect(lines(t, i).map((m) => [m.from, m.text, m.note])).toEqual([
        [bo, `${bo} gave themselves 5`, true],
      ]);
    }
    // The game's own actions still work, and a refusal comes back as the verdict.
    expect(await t.act(2, { type: "noop" })).toEqual({ outcome: "accepted" });
    expect(await t.tool(1, "give", { v: "x" })).toEqual({
      outcome: "refused",
      message: "Pick an amount",
    });
    expect(await t.tool(1, "nope")).toMatchObject({ outcome: "refused", message: "Unknown tool" });
    expect(lines(t, 0)).toHaveLength(1);
  });

  it("a call with no note says nothing in chat", async () => {
    const t = await make();
    await t.start();
    expect(await t.tool(0, "quiet")).toEqual({ outcome: "accepted" });
    await t.ticks(3);
    expect(lines(t, 1)).toHaveLength(0);
  });

  it("resync sends a full game to every seat and refreshes the host's own page", async () => {
    const t = await make();
    await t.start();
    const fulls: number[] = [];
    const off = t.observe((e) => {
      const d = e.message.data as { k?: string } | null;
      if (e.direction === "down" && d?.k === "f") fulls.push(e.player);
    });
    // Without resync nothing carries the change to the pages' copies.
    await t.tool(1, "quiet");
    await t.ticks(10);
    expect(t.hostGame()?.game.extra).toBe(9);
    for (const i of [0, 1, 2]) expect(t.game(i)?.game.extra).toBeUndefined();
    expect(fulls).toEqual([]);

    await t.tool(1, "shape");
    await t.ticks(10);
    off();
    const host = t.hostIndex();
    expect([...fulls].sort()).toEqual([0, 1, 2].filter((i) => i !== host));
    for (const i of [0, 1, 2]) expect(t.game(i)?.game.extra).toBe(7);
    expect(t.game(host)?.game.extra).toBe(7);
  });

  it("a resync keeps everyone's held controls and does not mark the frame restored", async () => {
    const t = await make();
    await t.start();
    const guest = [0, 1, 2].find((i) => i !== t.hostIndex()) as number;
    const handle = (t.sessions[guest] as Table["sessions"][number]).attach();
    t.setControls(guest, { dx: 1 });
    await t.ticks(5);
    handle.frame();
    const sent: { c: Ctl; z?: number }[] = [];
    const off = t.observe((e) => {
      const d = e.message.data as { k?: string; c?: Ctl; z?: number } | null;
      if (e.direction === "up" && e.player === guest && d?.k === "c") {
        sent.push(d as { c: Ctl; z?: number });
      }
    });
    await t.tool(guest, "shape");
    await t.ticks(10);
    off();
    expect(t.game(guest)?.game.extra).toBe(7);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((d) => d.c.dx === 1 && d.z !== 1)).toBe(true);
    expect(handle.frame().restored).toBe(false);
  });

  it("a host loading a round without the flag sets it from its own build", async () => {
    const t = await make();
    await t.start();
    await t.ticks(10);
    const snapshot = t.snapshot();
    const room = snapshot.rooms[0] as { checkpoint?: { state?: { game?: { tools?: true } } } };
    // biome-ignore lint/style/noNonNullAssertion: the round is in the checkpoint after a few ticks
    delete room.checkpoint!.state!.game!.tools;
    await t.restart({ snapshot });
    await t.ticks(5);
    expect(t.hostGame()?.tools).toBe(true);
    expect(await t.tool(0, "give", { v: 1 })).toEqual({ outcome: "accepted" });
  });

  it("a second test-build host loads a tools round and accepts calls", async () => {
    const t = await make();
    await t.start();
    await t.tool(0, "give", { v: 2 });
    await t.ticks(15); // a save reaches the relay
    const old = t.hostIndex();
    const next = await t.killHost();
    await t.ticks(20);
    expect(next).not.toBe(old);
    expect(t.hostIndex()).toBe(next);
    expect(t.hostGame()?.tools).toBe(true);
    const caller = [0, 1, 2].find((i) => i !== old && i !== next) as number;
    expect(await t.tool(caller, "give", { v: 3 })).toEqual({ outcome: "accepted" });
    expect(t.hostGame()?.game.n).toBeGreaterThanOrEqual(3);
  });

  it("the flag is saved with the round", async () => {
    const t = await make();
    await t.start();
    await t.ticks(15);
    expect(t.savedGame()?.tools).toBe(true);
  });

  it("the same inputs and seed give the same state", async () => {
    const run = async () => {
      const t = await make();
      await t.start();
      await t.tool(1, "give", { v: 3 });
      await t.ticks(4);
      await t.tool(0, "shape");
      await t.tool(2, "give", { v: 4 });
      await t.ticks(20);
      // Seat ids are random per table; everything else must match.
      const { game: g, tick, rng, batch, tools: flag } = t.hostGame() as RoundState<S>;
      return { g, tick, rng, batch, flag };
    };
    expect(await run()).toEqual(await run());
  });
});

// -- straight on the simulation ---------------------------------------------------------------

function sim(withTools: AnyHostTools | null) {
  const clock = createFakeClock(5_000);
  const port = inProcessSimulation(game, { clock, ...(withTools && { tools: withTools }) });
  const out: SimToPage[] = [];
  port.listen((m) => {
    out.push(m);
    if (m.t === "save") port.post({ t: "confirmed", tick: (m.state as RoundState<unknown>).tick });
  });
  const players = ["a", "b"].map((id) => ({ id, name: id }));
  const start = () =>
    port.post({ t: "start", sim: 1, players, config: {}, seed: 3, round: 2, offset: 0 });
  const saved = (over: Partial<RoundState<S>> = {}): RoundState<S> => ({
    f: 1,
    round: 2,
    tick: 0,
    rng: 1,
    seats: ["a", "b"],
    game: { n: 0, seen: 0 },
    batch: 0,
    acts: {},
    ...over,
  });
  let n = 0;
  const tool = (id: string, args?: unknown, player = "a") =>
    port.post({ t: "action", player, n: ++n, action: { type: "@tools", id, args } });
  const verdicts = () =>
    out.flatMap((m) => (m.t === "batch" ? m.verdicts : [])).map((v) => [v.n, v.ok, v.m]);
  const state = () => {
    port.post({ t: "full" });
    return (out.filter((m) => m.t === "full").at(-1) as { state: RoundState<S> }).state;
  };
  return { clock, port, out, start, saved, tool, verdicts, state };
}

describe("host tools: the simulation", () => {
  it("start sets the flag only with tool code, load keeps what a saved round had", () => {
    const withTools = sim(tools);
    withTools.start();
    expect(withTools.state().tools).toBe(true);
    const without = sim(null);
    without.start();
    expect(without.state().tools).toBeUndefined();

    // A saved round (not fresh) never gains the flag; a fresh one does; a flagged one keeps it.
    const saved = sim(tools);
    saved.port.post({ t: "load", sim: 1, state: saved.saved({ tick: 9 }), offset: 0 });
    expect(saved.state().tools).toBeUndefined();
    const fresh = sim(tools);
    fresh.port.post({ t: "load", sim: 1, state: fresh.saved(), offset: 0, fresh: true });
    expect(fresh.state().tools).toBe(true);
    const flagged = sim(null);
    flagged.port.post({
      t: "load",
      sim: 1,
      state: flagged.saved({ tick: 9, tools: true }),
      offset: 0,
    });
    expect(flagged.state().tools).toBe(true);
  });

  it("a loaded world (own) is on or off by this build alone, whatever the state carried", () => {
    const on = sim(tools);
    on.port.post({ t: "load", sim: 1, state: on.saved({ tick: 9 }), offset: 0, own: true });
    expect(on.state().tools).toBe(true);
    on.tool("give", { v: 5 });
    expect(on.state().game.n).toBe(5);
    const off = sim(null);
    off.port.post({
      t: "load",
      sim: 1,
      state: off.saved({ tick: 9, tools: true }),
      offset: 0,
      own: true,
    });
    expect(off.state().tools).toBeUndefined();
  });

  it("refuses with tools loaded when the round has no flag, applies with both", () => {
    const h = sim(tools);
    h.port.post({ t: "load", sim: 1, state: h.saved({ tick: 9 }), offset: 0 });
    h.tool("give", { v: 5 });
    h.clock.advance(TICK_MS * 2);
    expect(h.verdicts()).toEqual([[1, false, "invalid action"]]);
    expect(h.state().game.n).toBe(0);
    expect(h.out.some((m) => m.t === "note")).toBe(false);

    // A tools round loaded by a host without tool code keeps the flag but refuses the call.
    const k = sim(null);
    k.port.post({ t: "load", sim: 1, state: k.saved({ tick: 9, tools: true }), offset: 0 });
    k.tool("give", { v: 5 });
    k.clock.advance(TICK_MS * 2);
    expect(k.verdicts()).toEqual([[1, false, "invalid action"]]);
    expect(k.state().tools).toBe(true);

    const g = sim(tools);
    g.start();
    g.tool("give", { v: 5 });
    expect(g.state().game.n).toBe(5);
    expect(g.out.filter((m) => m.t === "note")).toEqual([
      { t: "note", sim: 1, player: "a", text: "a gave themselves 5" },
    ]);
  });

  it("limits a player to 4 calls a second and says Slow down", () => {
    const h = sim(tools);
    h.start();
    for (let i = 0; i < TOOL_CALLS_PER_SECOND + 2; i++) h.tool("quiet");
    h.tool("quiet", undefined, "b"); // another player has their own allowance
    h.clock.advance(TICK_MS * 2);
    expect(h.verdicts().map((v) => v[1])).toEqual([true, true, true, true, false, false, true]);
    expect(h.verdicts()[4]).toEqual([5, false, "Slow down"]);
    h.clock.advance(TICK_MS * TICK_RATE);
    h.tool("quiet");
    h.clock.advance(TICK_MS * 2);
    expect(h.verdicts().at(-1)).toEqual([8, true, undefined]);
  });

  it("runs the tool tick before the game's tick, only in a tools round", () => {
    const h = sim(tools);
    h.start();
    h.clock.advance(TICK_MS * 10);
    expect(h.state().game.seen).toBe(10);

    const plain = sim(tools);
    plain.port.post({ t: "load", sim: 1, state: plain.saved({ tick: 9 }), offset: 0 });
    plain.clock.advance(TICK_MS * 10);
    expect(plain.state().game.seen).toBe(0);

    const none = sim(null);
    none.start();
    none.clock.advance(TICK_MS * 10);
    expect(none.state().game.seen).toBe(0);
  });

  it("catches a throwing tool tick, turns it off for the run and keeps the round going", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const h = sim(throwing);
    h.start();
    h.clock.advance(TICK_MS * 10);
    const state = h.state();
    expect(state.tick).toBe(10);
    expect(state.game.seen).toBe(3); // counted up to the throw, then off
    expect(h.out.some((m) => m.t === "error")).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("the same inputs and seed give the same state", () => {
    const play = () => {
      const h = sim(tools);
      h.start();
      h.tool("give", { v: 2 });
      h.clock.advance(TICK_MS * 6);
      h.tool("shape", undefined, "b");
      h.clock.advance(TICK_MS * 6);
      return h.state();
    };
    expect(play()).toEqual(play());
  });
});

describe("host tools: local play", () => {
  it("an in-process simulation with a loader waits for it, then runs a tools round", async () => {
    const clock = createFakeClock(5_000);
    let resolve: (t: AnyHostTools) => void = () => {};
    const port = inProcessSimulation(game, {
      clock,
      tools: () => new Promise<AnyHostTools>((r) => (resolve = r)),
    });
    const out: SimToPage[] = [];
    port.listen((m) => void out.push(m));
    port.post({
      t: "start",
      sim: 1,
      players: [{ id: "a", name: "a" }],
      config: {},
      seed: 3,
      round: 2,
      offset: 0,
    });
    expect(out).toEqual([]);
    resolve(tools);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    const full = out.find((m) => m.t === "full") as { state: RoundState<S> } | undefined;
    expect(full?.state.tools).toBe(true);
    port.post({
      t: "action",
      player: "a",
      n: 1,
      action: { type: "@tools", id: "give", args: { v: 2 } },
    });
    expect(out.some((m) => m.t === "note")).toBe(true);
  });
});

// -- the worker ------------------------------------------------------------------------------

describe("host tools: the worker", () => {
  function scope() {
    const posted: SimToPage[] = [];
    const listeners: ((event: { data: unknown }) => void)[] = [];
    const s: WorkerScope = {
      postMessage: (m) => void posted.push(m as SimToPage),
      addEventListener: (_type, listener) => void listeners.push(listener),
    };
    const send = (data: PageToSim) => {
      for (const l of listeners) l({ data });
    };
    return { s, posted, send };
  }
  const startMessage: PageToSim = {
    t: "start",
    sim: 1,
    players: [
      { id: "a", name: "a" },
      { id: "b", name: "b" },
    ],
    config: {},
    seed: 3,
    round: 2,
    offset: 0,
  };
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  it("queues start until the loader resolves, then starts a tools round", async () => {
    const clock = createFakeClock(5_000);
    const w = scope();
    let resolve: (t: AnyHostTools) => void = () => {};
    const loader = () => new Promise<AnyHostTools>((r) => (resolve = r));
    runRealtimeWorker(game, { scope: w.s, clock, tools: loader });
    w.send(startMessage);
    w.send({ t: "clock", offset: 0 });
    await flush();
    expect(w.posted).toEqual([]);

    resolve(tools);
    await flush();
    const full = w.posted.find((m) => m.t === "full");
    expect((full as { state: RoundState<S> }).state.tools).toBe(true);

    w.send({
      t: "action",
      player: "a",
      n: 1,
      action: { type: "@tools", id: "give", args: { v: 2 } },
    });
    expect(w.posted.some((m) => m.t === "note")).toBe(true);
  });

  it("goes on without tools when the loader fails, and starts at once without a loader", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = scope();
    runRealtimeWorker(game, {
      scope: failing.s,
      clock: createFakeClock(5_000),
      tools: () => Promise.reject(new Error("no chunk")),
    });
    failing.send(startMessage);
    await flush();
    const full = failing.posted.find((m) => m.t === "full");
    expect((full as { state: RoundState<S> }).state.tools).toBeUndefined();
    error.mockRestore();

    const plain = scope();
    runRealtimeWorker(game, { scope: plain.s, clock: createFakeClock(5_000) });
    plain.send(startMessage);
    expect(plain.posted.some((m) => m.t === "full")).toBe(true);
  });
});
