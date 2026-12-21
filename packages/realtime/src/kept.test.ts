/**
 * The host store (`ctx.keep`, `RealtimeBoardProps.kept`): kept on the host's page outside the
 * round, read by the host directly and by guests through `kq` and `ka`.
 */
import { GameError } from "@games/game";
import { createFakeClock } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createRealtimeTable, type RealtimeTable, type Traffic } from "./testing";
import { defineRealtimeGame, KEPT_ANSWERS_PER_SECOND, KEPT_RETRY_MS, TICK_MS } from "./types";
import { inProcessSimulation, type SimToPage } from "./worker";

// -- a small game that keeps what it is told -----------------------------------------

interface S {
  n: number;
}
type A = { type: "keep"; key: string; v: number } | { type: "noop" };
type Ctl = { dx: number };
type Cfg = Record<string, never>;
type Snap = { n: number };

const game = defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
  id: "kept-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
  parseAction(raw) {
    const a = raw as A;
    if (a?.type !== "keep" && a?.type !== "noop") throw new GameError("bad action");
    return a;
  },
  setup: () => ({ n: 0 }),
  createScratch: () => null,
  tick() {},
  action(state, _scratch, _actor, action, ctx) {
    state.n++;
    if (action.type === "keep") ctx.keep(action.key, { v: action.v });
  },
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ n: state.n }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
});

type Table = RealtimeTable<S, Ctl, A, Cfg, Snap, string>;
const make = (players = 3) => createRealtimeTable(game, { players, seed: 5 });
const kept = (t: Table, i: number) => (t.sessions[i] as Table["sessions"][number]).kept;
const idOf = (t: Table, i: number) => t.sessions[i]?.getSnapshot().me as string;

/** Counts host-store messages on the wire. */
function watch(t: Table) {
  const seen: { direction: string; player: number; message: Traffic }[] = [];
  const off = t.observe((e) => {
    const k = (e.message.data as { k?: string } | null)?.k;
    if (k === "kq" || k === "ka") seen.push(e);
  });
  const count = (k: string, direction: string, player?: number) =>
    seen.filter(
      (e) =>
        (e.message.data as { k: string }).k === k &&
        e.direction === direction &&
        (player === undefined || e.player === player),
    ).length;
  return { seen, count, off };
}

describe("host store: the worker path", () => {
  it("a keep survives a worker restart on the same page and is answered after it", async () => {
    const t = await make();
    await t.start();
    expect(await t.act(0, { type: "keep", key: "day:1", v: 11 })).toEqual({ outcome: "accepted" });
    await t.ticks(5);
    expect(kept(t, 0).get("day:1")).toEqual({ state: "ready", value: { v: 11 } });

    // Nobody else is in front, so hiding the host's tab stops its worker and hands nothing on.
    await t.setVisible(1, false);
    await t.setVisible(2, false);
    await t.ticks(5);
    await t.setVisible(0, false);
    await t.ticks(3);
    await t.setVisible(0, true);
    await t.ticks(20);
    expect(t.hostIndex()).toBe(0);
    expect(kept(t, 0).keys()).toEqual(["day:1"]);

    expect(kept(t, 1).get("day:1")).toEqual({ state: "loading" });
    await t.ticks(5);
    expect(kept(t, 1).get("day:1")).toEqual({ state: "ready", value: { v: 11 } });
    expect(kept(t, 1).keys()).toBeNull();
    await t.ticks(5);
    expect(kept(t, 1).keys()).toEqual(["day:1"]);
  });

  it("a host migration leaves the new host with an empty store and the guest gets null", async () => {
    const t = await make();
    await t.start();
    await t.act(0, { type: "keep", key: "day:1", v: 11 });
    await t.ticks(10);
    // Guest 2 holds the answer from the old host.
    kept(t, 2).get("day:1");
    await t.ticks(5);
    expect(kept(t, 2).get("day:1")).toEqual({ state: "ready", value: { v: 11 } });

    const next = await t.killHost();
    expect(next).toBeGreaterThan(0);
    await t.ticks(10);
    expect(kept(t, next).get("day:1")).toEqual({ state: "missing" });
    expect(kept(t, next).keys()).toEqual([]);

    // A guest of the new host: its cache of the old host's answers is gone, and the new host says null.
    const guest = next === 1 ? 2 : 1;
    expect(kept(t, guest).get("day:1")).toEqual({ state: "loading" });
    await t.ticks(5);
    expect(kept(t, guest).get("day:1")).toEqual({ state: "missing" });
  });

  it("ka goes only to the asking id; a third device receives nothing", async () => {
    const t = await make();
    await t.start();
    await t.act(0, { type: "keep", key: "day:1", v: 11 });
    await t.ticks(5);
    const w = watch(t);
    kept(t, 1).get("day:1");
    await t.ticks(5);
    expect(w.count("kq", "up", 1)).toBe(1);
    expect(w.count("ka", "up", 0)).toBe(1);
    const answer = w.seen.find((e) => e.direction === "up" && e.player === 0);
    expect(answer?.message.to).toBe(idOf(t, 1));
    expect(w.count("ka", "down", 1)).toBe(1);
    expect(w.count("ka", "down", 2)).toBe(0);
    expect(w.count("ka", "down", 0)).toBe(0);
    w.off();
  });

  it("drops an answer of another epoch: the old host's late `ka` never shows", async () => {
    const t = await make();
    await t.start();
    await t.act(0, { type: "keep", key: "day:1", v: 11 });
    await t.ticks(10);
    // Both guests ask; the old host's answers sit 2 s in flight to them.
    const undo = [1, 2].map((i) => t.delay(i, "down", 2000));
    kept(t, 1).get("day:1");
    kept(t, 2).get("day:1");
    await t.ticks(3);
    await t.disconnect(0);
    const next = t.hostIndex();
    expect(next).toBeGreaterThan(0);
    const guest = next === 1 ? 2 : 1;
    for (const off of undo) off();
    await t.advance(3000);
    // The answer of the old host and epoch arrived and was dropped: never "ready".
    expect(kept(t, guest).get("day:1").state).not.toBe("ready");
    // Its retry reaches the new host, which holds nothing.
    await t.advance(KEPT_RETRY_MS + 500);
    expect(kept(t, guest).get("day:1")).toEqual({ state: "missing" });
  });

  it("a fifth request inside one second gets no answer and the guest's retry does", async () => {
    const t = await make();
    await t.start();
    const w = watch(t);
    const keys = Array.from({ length: KEPT_ANSWERS_PER_SECOND + 1 }, (_, i) => `k${i}`);
    for (const key of keys) kept(t, 1).get(key);
    await t.advance(500);
    const states = () => keys.map((key) => kept(t, 1).get(key).state);
    expect(states()).toEqual(["missing", "missing", "missing", "missing", "loading"]);
    expect(w.count("ka", "down", 1)).toBe(KEPT_ANSWERS_PER_SECOND);
    // The retry comes after `KEPT_RETRY_MS`, when the window has passed.
    await t.advance(KEPT_RETRY_MS + 200);
    expect(states().every((s) => s === "missing")).toBe(true);
    expect(w.count("kq", "up", 1)).toBe(keys.length + 1);
    w.off();
  });

  it("on the host page `get` and `keys` send no relay message", async () => {
    const t = await make();
    await t.start();
    await t.act(0, { type: "keep", key: "day:1", v: 11 });
    await t.ticks(5);
    const w = watch(t);
    expect(kept(t, 0).get("day:1").state).toBe("ready");
    expect(kept(t, 0).get("day:2").state).toBe("missing");
    expect(kept(t, 0).keys()).toEqual(["day:1"]);
    await t.ticks(5);
    expect(w.seen).toEqual([]);
    w.off();
  });

  it("a game that never calls keep sends and stores nothing", async () => {
    const t = await make();
    await t.start();
    const w = watch(t);
    expect(await t.act(1, { type: "noop" })).toEqual({ outcome: "accepted" });
    await t.ticks(60);
    expect(w.seen).toEqual([]);
    expect(kept(t, 0).keys()).toEqual([]);
    w.off();
  });

  it("the store is dropped with the round", async () => {
    const t = await make();
    await t.start();
    await t.act(0, { type: "keep", key: "day:1", v: 11 });
    await t.ticks(5);
    expect(kept(t, 0).keys()).toEqual(["day:1"]);
    await t.run(t.sessions[0]?.backToLobby() as Promise<void>);
    await t.start();
    expect(kept(t, t.hostIndex()).keys()).toEqual([]);
  });
});

describe("host store: the worker's messages", () => {
  it("posts a keep at once, before the save and the full game that follow it", () => {
    const clock = createFakeClock(5_000);
    const port = inProcessSimulation(game, { clock });
    const out: SimToPage[] = [];
    port.listen((m) => {
      out.push(m);
      if (m.t === "save") port.post({ t: "confirmed", tick: m.state.tick });
    });
    port.post({
      t: "start",
      sim: 1,
      players: ["a", "b"].map((id) => ({ id, name: id })),
      config: {},
      seed: 1,
      round: 1,
      offset: 0,
    });
    port.post({ t: "action", player: "a", n: 1, action: { type: "keep", key: "k", v: 1 } });
    port.post({ t: "full" });
    clock.advance(TICK_MS * 10);
    // The first `full` is the one `start` sent; the one that must follow the keep answers `full`.
    const at = (kind: string) =>
      out.findIndex((m) => m.t === kind && (kind !== "full" || m !== out[0]));
    const keep = out.findIndex((m) => m.t === "keep");
    expect(out[keep]).toEqual({ t: "keep", sim: 1, key: "k", value: { v: 1 } });
    expect(keep).toBeGreaterThan(0);
    expect(keep).toBeLessThan(at("full"));
    expect(keep).toBeLessThan(at("save"));
    expect(out.filter((m) => m.t === "keep")).toHaveLength(1);
  });
});
