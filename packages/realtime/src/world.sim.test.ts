/**
 * The worker's side of a `world` game, with no page and no relay: the world is built from `load`,
 * `area` runs at save ticks for the seats asked for, the world hears the cache's news and the stream
 * resets, a capture serialises the world at the tick boundary, and the last accepted controls
 * outlive the held input. `near` runs with every snapshot for the seats that are there.
 */
import { createFakeClock } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { SAVE_EVERY, SNAPSHOT_EVERY, TICK_MS } from "./types";
import type { PageToSim, SimToPage } from "./worker";
import { inProcessSimulation } from "./worker";
import { createWorldGame, type Head, type WConfig } from "./world.fixture";

function make(config: Partial<WConfig> = {}) {
  const fx = createWorldGame(config);
  const clock = createFakeClock(5_000);
  const port = inProcessSimulation(fx.game, { clock });
  const out: SimToPage[] = [];
  port.listen((m) => {
    out.push(m);
    if (m.t === "save") port.post({ t: "confirmed", tick: m.state.tick });
  });
  const state = {
    f: 1 as const,
    round: 3,
    tick: 0,
    rng: 9,
    seats: ["a", "b"],
    game: { ticks: 0, pad: "" },
    batch: 0,
    acts: {},
    worldEpoch: 1,
  };
  const load = (extra: Partial<Extract<PageToSim, { t: "load" }>> = {}) =>
    port.post({
      t: "load",
      sim: 1,
      state,
      offset: 0,
      config: fx.config,
      world: { seed: 11, save: null },
      ...extra,
    });
  const of = <T extends SimToPage["t"]>(t: T) =>
    out.filter((m): m is Extract<SimToPage, { t: T }> => m.t === t);
  const run = (ticks: number) => clock.advance(ticks * TICK_MS + 1);
  return { fx, port, clock, out, load, of, run };
}

describe("a world in the worker", () => {
  it("is built from `load` (new, or from the save's data) and handed to the rules as ctx.world", () => {
    const a = make();
    a.load();
    expect(a.fx.worlds).toHaveLength(1);
    expect(a.fx.world()).toMatchObject({ seed: 11, loaded: null });
    a.run(10);
    expect(a.fx.world().ticks).toBe(10); // the tick hook saw the same object

    const b = make();
    b.load({ world: { seed: 0, save: { seed: 4, ticks: 2 } } });
    expect(b.fx.world().loaded).toEqual({ seed: 4, ticks: 2 });
  });

  it("a load without its world fails the run instead of playing without one", () => {
    const a = make();
    a.load({ world: undefined });
    expect(a.of("error")[0]?.message).toContain("needs its world");
    expect(a.fx.worlds).toHaveLength(0);
  });

  it("area runs at a save tick for the seats asked for, with the budget and the stream number echoed; none asked, no `area`", () => {
    const a = make({ items: 1, itemBytes: 12_000, pieceBytes: 6_000 });
    a.load();
    a.run(SAVE_EVERY);
    expect(a.of("save")[0]?.area).toBeUndefined(); // nobody asked
    a.port.post({ t: "areaWant", seats: [{ seat: "b", budget: 5_000, s: 4 }] });
    expect(a.fx.world().areaCalls).toEqual([]); // not before the save tick
    a.run(SAVE_EVERY);
    const save = a.of("save")[1];
    expect(save?.area).toHaveLength(1);
    expect(save?.area?.[0]).toMatchObject({ seat: "b", s: 4 });
    expect(save?.area?.[0]?.pieces).toHaveLength(2); // the item, whole
    expect(a.fx.world().areaCalls).toEqual([{ seat: "b", budget: 5_000, controls: null }]);
    a.run(SAVE_EVERY);
    expect(a.of("save")[2]?.area).toBeUndefined(); // a request is answered once
  });

  it("a seat that is not in the round gets an empty answer, so the request closes", () => {
    const a = make();
    a.load();
    a.port.post({ t: "areaWant", seats: [{ seat: "nobody", budget: 100, s: 1 }] });
    a.run(SAVE_EVERY);
    expect(a.of("save")[0]?.area).toEqual([{ seat: "nobody", pieces: [], s: 1 }]);
  });

  it("areaAck reaches the world with the cache's news; areaReset reaches it and drops a request still open", () => {
    const a = make();
    a.load();
    a.port.post({ t: "areaAck", seat: "b", news: { installed: ["c0"] } });
    expect(a.fx.world().acks).toEqual([{ seat: "b", news: { installed: ["c0"] } }]);
    a.port.post({ t: "areaWant", seats: [{ seat: "b", budget: 100, s: 1 }] });
    a.port.post({ t: "areaReset", seat: "b" });
    expect(a.fx.world().resets).toEqual(["b"]);
    a.run(SAVE_EVERY);
    expect(a.of("save")[0]?.area).toBeUndefined();
  });

  it("the last accepted controls outlive clearHeld (a drop) and a stand-in sample is not one", () => {
    const a = make();
    a.load();
    const want = () => {
      a.port.post({ t: "areaWant", seats: [{ seat: "a", budget: 10 }] });
      a.run(SAVE_EVERY);
    };
    want();
    expect(a.fx.world().areaCalls.at(-1)?.controls).toBeNull(); // none yet
    a.port.post({ t: "controls", player: "a", n: 1, at: 5_000, controls: { dx: 3 } });
    a.port.post({
      t: "controls",
      player: "a",
      n: 2,
      at: 5_010,
      controls: { dx: 0 },
      standIn: true,
    });
    want();
    expect(a.fx.world().areaCalls.at(-1)?.controls).toEqual({ dx: 3 });
    a.port.post({ t: "connected", player: "a", connected: false }); // clearHeld
    a.port.post({ t: "connected", player: "a", connected: true });
    want();
    expect(a.fx.world().areaCalls.at(-1)?.controls).toEqual({ dx: 3 });
  });

  it("a capture serialises the world with toSave at the tick the head is copied; the head copy carries no world", () => {
    const a = make();
    a.load();
    a.run(9);
    a.port.post({ t: "capture", id: 1, pause: false });
    const captured = a.of("captured")[0];
    expect(a.fx.world().toSaves).toBe(1);
    const head = captured?.state.game as Head;
    expect(captured?.save).toMatchObject({ head: { ticks: head.ticks }, ticks: head.ticks });
    expect(JSON.stringify(captured?.state)).not.toContain("seed");
    // A save tick never serialised it.
    expect(a.fx.world().jsonCalls).toBe(0);
  });

  it("a capture says how long it blocked the worker: its own work, and the last post of one, never the wait before it", () => {
    const a = make();
    a.load();
    a.run(9);
    const world = a.fx.world();
    // The definition's `toSave` reads `world.seed`: it takes 40 ms on this device.
    Object.defineProperty(world, "seed", {
      get() {
        a.clock.advance(40);
        return 11;
      },
    });
    // Handing the answer over (the structured clone of a real post) takes 25 ms.
    a.port.listen((m) => {
      if (m.t === "captured") a.clock.advance(25);
    });
    // Paused, so no tick timer runs inside the clock steps above.
    a.port.post({ t: "capture", id: 1, pause: true });
    a.clock.advance(700); // the page is busy: this is no cost of a capture
    a.port.post({ t: "capture", id: 2, pause: true });
    expect(a.of("captured").map((m) => m.block)).toEqual([40, 65]);
  });

  it("a capture whose toSave throws gets no answer (the page's capture times out) and the run goes on", () => {
    const a = make();
    a.load();
    const world = a.fx.world();
    // The definition's `toSave` reads `world.seed`: make that read throw.
    Object.defineProperty(world, "seed", {
      get() {
        throw new Error("boom");
      },
    });
    a.port.post({ t: "capture", id: 1, pause: false });
    expect(a.of("captured")).toEqual([]);
    a.run(SAVE_EVERY);
    expect(a.of("save").length).toBeGreaterThan(0);
  });
});

describe("near in the worker", () => {
  it("runs once for every seat with each snapshot, with the seat's last accepted controls", () => {
    const a = make({ near: true });
    a.load();
    a.run(SNAPSHOT_EVERY);
    expect(a.fx.world().nearCalls).toEqual([
      { seat: "a", tick: 2, controls: null },
      { seat: "b", tick: 2, controls: null },
    ]);
    expect(a.of("snapshot")[0]?.near).toEqual([
      ["a", { for: "a", t: 2 }],
      ["b", { for: "b", t: 2 }],
    ]);
    a.port.post({ t: "controls", player: "b", n: 1, at: 5_070, controls: { dx: 3 } });
    a.port.post({
      t: "controls",
      player: "b",
      n: 2,
      at: 5_071,
      controls: { dx: 0 },
      standIn: true,
    });
    a.run(SNAPSHOT_EVERY);
    expect(a.fx.world().nearCalls.slice(2)).toEqual([
      { seat: "a", tick: 4, controls: null },
      { seat: "b", tick: 4, controls: { dx: 3 } }, // the stand-in is not a sample, as for `area`
    ]);
  });

  it("skips a seat that dropped until it is back, and one that is gone for good", () => {
    const a = make({ near: true });
    a.load();
    const seats = () => {
      a.run(SNAPSHOT_EVERY);
      return a
        .of("snapshot")
        .at(-1)
        ?.near?.map(([seat]) => seat);
    };
    a.port.post({ t: "connected", player: "b", connected: false });
    expect(seats()).toEqual(["a"]);
    a.port.post({ t: "connected", player: "b", connected: true });
    expect(seats()).toEqual(["a", "b"]);
    a.port.post({ t: "gone", player: "b" });
    expect(seats()).toEqual(["a"]);
    expect(a.fx.world().nearCalls.filter((c) => c.seat === "b")).toHaveLength(1);
  });

  it("the last snapshot of a round has it too", () => {
    const a = make({ near: true });
    a.load();
    a.run(3); // an odd tick: no snapshot is due
    a.fx.ending.when = true;
    a.run(1);
    expect(a.out.slice(-2).map((m) => m.t)).toEqual(["snapshot", "over"]);
    expect(a.of("snapshot").at(-1)).toMatchObject({
      tick: 4,
      near: [
        ["a", { for: "a", t: 4 }],
        ["b", { for: "b", t: 4 }],
      ],
    });
  });

  it("is left out of the message when nobody gets anything, and in a game without it", () => {
    const a = make({ near: true });
    a.load();
    a.fx.world().nearOverride = () => null;
    const b = make();
    b.load();
    for (const x of [a, b]) {
      x.run(SNAPSHOT_EVERY);
      expect(x.of("snapshot")).toHaveLength(1);
      expect(Object.keys(x.of("snapshot")[0] as object)).not.toContain("near");
    }
    expect(b.fx.world().nearCalls).toEqual([]);
  });
});
