/**
 * The owner role in the worker (`ctx.owner`): phase-like commands guarded by it, through the real
 * worker path (`createRealtimeTable`) and at the simulation's port for message order.
 */
import { GameError } from "@games/game";
import { createFakeClock } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createRealtimeTable, type RealtimeTable } from "./testing";
import { defineRealtimeGame, type RoundState, TICK_MS } from "./types";
import { inProcessSimulation, type SimToPage } from "./worker";

// -- a small game with owner-only phase commands ------------------------------------

interface S {
  phase: "day" | "shift" | "over";
  day: number;
  len: number;
  finished: boolean;
  /** `ctx.owner` as the last `playerGone` saw it. */
  goneOwner: string | null;
}
type A =
  | { type: "toShift" }
  | { type: "continue" }
  | { type: "over" }
  | { type: "setLen"; v: number };

const NOT_OWNER = "Only the owner can do that.";
let scratches = 0;

type Ctl = { dx: number };
type Cfg = Record<string, never>;
type Snap = { x: number[] };

const game = defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
  id: "owner-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
  parseAction(raw) {
    const a = raw as A;
    if (!["toShift", "continue", "over", "setLen"].includes(a?.type)) {
      throw new GameError("bad action");
    }
    return a;
  },
  setup: () => ({ phase: "day", day: 1, len: 10, finished: false, goneOwner: null }),
  createScratch() {
    scratches++;
    return null;
  },
  tick() {},
  action(state, _scratch, actor, action, ctx) {
    if (action.type === "toShift") {
      if (state.phase !== "day") throw new GameError("The day is over.");
      state.phase = "shift";
      return;
    }
    if (actor !== ctx.owner) throw new GameError(NOT_OWNER);
    if (action.type === "setLen") state.len = action.v;
    else if (action.type === "over") state.phase = "over";
    else if (state.phase === "shift") {
      state.phase = "day";
      state.day++;
    } else throw new GameError("The day is over.");
  },
  playerGone(state, _scratch, player, ctx) {
    state.goneOwner = ctx.owner;
    if (state.phase === "over" && player === ctx.owner) state.finished = true;
  },
  result: (state) => (state.finished ? { winner: null, placements: [] } : null),
  snapshot: () => ({ x: [] }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
});

type Table = RealtimeTable<S, Ctl, A, Cfg, Snap, string>;
const make = (players = 3) => createRealtimeTable(game, { players, seed: 5 });
const host = (t: Table) => t.hostGame() as RoundState<S>;
const idOf = (t: Table, i: number) => t.sessions[i]?.getSnapshot().me as string;
const ownerIndex = (t: Table, among: number[]) =>
  among.find((i) => t.sessions[i]?.getSnapshot().isOwner) ?? -1;

describe("owner role in the worker: worker path", () => {
  it("owner grace expiry without worker restart", async () => {
    const t = await make();
    await t.start();
    await t.ticks(15);
    // The owner (seat 0) hosts. Hide its tab: the role goes to a player in front, whose worker
    // then runs on while the owner is just a guest.
    expect(t.hostIndex()).toBe(0);
    await t.setVisible(0, false);
    await t.ticks(15);
    expect(t.hostIndex()).not.toBe(0);
    expect(ownerIndex(t, [0, 1, 2])).toBe(0);
    expect(await t.act(0, { type: "setLen", v: 20 })).toEqual({ outcome: "accepted" });
    expect(host(t).game.len).toBe(20);
    const installs = scratches;

    await t.disconnect(0);
    await t.advance(16_500);
    const next = ownerIndex(t, [1, 2]);
    expect(next).toBeGreaterThan(0);

    // The owner is back as a guest: the same run now judges it against the new owner.
    await t.reconnect(0);
    await t.ticks(60);
    expect(await t.act(0, { type: "setLen", v: 30 })).toEqual({
      outcome: "refused",
      message: NOT_OWNER,
    });
    expect(await t.act(next, { type: "setLen", v: 40 })).toEqual({ outcome: "accepted" });
    expect(host(t).game.len).toBe(40);
    // No restart: the rules were never given a new scratch.
    expect(scratches).toBe(installs);
  });

  it("voluntary owner leave in a failed day with host migration", async () => {
    const t = await make();
    await t.start();
    expect(t.hostIndex()).toBe(0);
    expect(await t.act(0, { type: "over" })).toEqual({ outcome: "accepted" });
    await t.ticks(30); // saved
    expect(t.savedGame()?.game.phase).toBe("over");

    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    await t.ticks(30);
    expect(t.hostIndex()).toBeGreaterThan(0);
    // The new host loaded the save with the old owner still named, knocked the leaver out, and the
    // rules saw it was the owner who left: the round has its result.
    const state = t.savedGame()?.game as S;
    expect(state.goneOwner).toBe(idOf(t, 0));
    expect(state.finished).toBe(true);
    const view = t.sessions[t.hostIndex()]?.getSnapshot();
    expect(view?.phase).toBe("ended");
    expect(view?.view?.result).toEqual({ winner: null, placements: [] });
  });

  it("successor's Continue in a successful shift", async () => {
    const t = await make();
    await t.start();
    expect(await t.act(1, { type: "toShift" })).toEqual({ outcome: "accepted" });
    await t.ticks(30); // saved in phase shift
    expect(t.savedGame()?.game.phase).toBe("shift");

    await t.run(t.sessions[0]?.leaveConfirmed() as Promise<void>);
    await t.ticks(30);
    const successor = ownerIndex(t, [1, 2]);
    expect(successor).toBeGreaterThan(0);
    const other = successor === 1 ? 2 : 1;
    expect(host(t).game.phase).toBe("shift");

    expect(await t.act(other, { type: "continue" })).toEqual({
      outcome: "refused",
      message: NOT_OWNER,
    });
    expect(host(t).game.phase).toBe("shift");
    expect(await t.act(successor, { type: "continue" })).toEqual({ outcome: "accepted" });
    expect(host(t).game.phase).toBe("day");
    expect(host(t).game.day).toBe(2);
  });
});

describe("owner role in the worker: order at the port", () => {
  const start = (owner?: string | null) => {
    const clock = createFakeClock(5_000);
    const port = inProcessSimulation(game, { clock });
    const out: SimToPage[] = [];
    port.listen((m) => void out.push(m));
    port.post({
      t: "start",
      sim: 1,
      players: ["a", "b"].map((id) => ({ id, name: id })),
      config: {},
      seed: 1,
      round: 1,
      offset: 0,
      ...(owner !== undefined && { owner }),
    });
    const act = (player: string, n: number, action: A) =>
      port.post({ t: "action", player, n, action });
    const verdicts = () => {
      clock.advance(TICK_MS * 4);
      return out.flatMap((m) => (m.t === "batch" ? m.verdicts : []));
    };
    return { port, act, verdicts };
  };

  it("owner change ordered with actions", () => {
    const h = start("a");
    h.act("b", 1, { type: "setLen", v: 1 }); // judged against the old owner
    h.port.post({ t: "owner", player: "b" });
    h.act("b", 2, { type: "setLen", v: 2 }); // against the new one
    h.act("a", 1, { type: "setLen", v: 3 }); // the old owner is refused now
    expect(h.verdicts()).toEqual([
      { p: "b", n: 1, ok: false, m: NOT_OWNER },
      { p: "b", n: 2, ok: true },
      { p: "a", n: 1, ok: false, m: NOT_OWNER },
    ]);
  });

  it("no owner is known until one is given, and the same one twice changes nothing", () => {
    const h = start();
    h.act("a", 1, { type: "setLen", v: 1 });
    h.port.post({ t: "owner", player: "a" });
    h.port.post({ t: "owner", player: "a" });
    h.act("a", 2, { type: "setLen", v: 2 });
    expect(h.verdicts()).toEqual([
      { p: "a", n: 1, ok: false, m: NOT_OWNER },
      { p: "a", n: 2, ok: true },
    ]);
  });

  it("a load carries the owner and does not put it in the saved round", () => {
    const clock = createFakeClock(5_000);
    const port = inProcessSimulation(game, { clock });
    const out: SimToPage[] = [];
    port.listen((m) => void out.push(m));
    const state: RoundState<S> = {
      f: 1,
      round: 1,
      tick: 5,
      rng: 1,
      seats: ["a", "b"],
      game: { phase: "over", day: 1, len: 10, finished: false, goneOwner: null },
      batch: 0,
      acts: {},
    };
    // "a" left, and was the owner when the new host loaded: the round ends with a result.
    port.post({ t: "load", sim: 1, state, offset: 0, missing: ["a"], owner: "a" });
    const full = out.find((m) => m.t === "full") as Extract<SimToPage, { t: "full" }>;
    expect((full.state as RoundState<S>).game.finished).toBe(true);
    expect(JSON.stringify(full.state)).not.toContain('"owner"');
    expect(out.some((m) => m.t === "over")).toBe(true);
  });
});
