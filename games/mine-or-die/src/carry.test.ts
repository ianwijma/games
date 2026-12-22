/** Belt carry (spec 1B, "Belt carry", d159), each through the host's tick and through `predict`. */
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { DIRS } from "./move";
import { predictFrom, snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { BELT_GAP, TICK_RATE, TUNING } from "./tuning";
import type { Controls, Rot } from "./types";
import { isBlocked, tileAt } from "./world";

const C = pitCentre(128);
const SPEED = TUNING.beltTilesPerSec;
const STILL: Controls = { x: 0, y: 0 };

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** A row of belts from x0 to x1 (inclusive) along `y`, all turned `rot`. */
function row(rig: Rig, x0: number, x1: number, y: number, rot: Rot): void {
  for (let x = x0; x <= x1; x++) rig.put("belt", x, y, rot);
}

const at = (rig: Rig) => must(rig.state.players.p0);

/** Plays `ticks` ticks of `controls` on the rig and the same samples through `predict`. */
function playAndPredict(rig: Rig, ticks: number, controls: Controls = STILL) {
  const snapshot = snapshotOf(rig.head);
  const start = structuredClone(rig.head);
  for (let i = 0; i < ticks; i++) rig.step([controls]);
  // The walk reads the host's world as the page's area cache (the cache itself is the next step).
  const predicted = must(
    predictFrom(
      snapshot,
      0,
      Array.from({ length: ticks }, () => controls),
      start,
      rig.world,
    ),
  );
  return { host: { x: at(rig).x, y: at(rig).y }, predicted };
}

describe("belt carry", () => {
  it("belt carry straight: standing still moves 1.875 tiles a second; walking adds; against still goes forward", () => {
    for (const [move, expected] of [
      [0, SPEED],
      [1, SPEED + TUNING.walkTilesPerSec],
      [-1, SPEED - TUNING.walkTilesPerSec],
    ] as const) {
      const rig = createRig(1);
      row(rig, C - 11, C - 3, C + 4, 0);
      rig.place(0, C - 8 + 0.5, C + 4.5);
      const x0 = at(rig).x;
      const { host, predicted } = playAndPredict(rig, TICK_RATE / 3, { x: move, y: 0 });
      expect(host.x - x0).toBeCloseTo(expected / 3, 1);
      expect(predicted).toEqual(host);
    }
  });

  it("belt carry corner: a carried player follows a turn onto the next belt's direction", () => {
    const rig = createRig(1);
    row(rig, C - 11, C - 4, C + 4, 0);
    // The turn: the belt at (C-3, C+4) goes -y, and so does the column above it.
    for (let y = C + 4; y >= C + 2; y--) rig.put("belt", C - 3, y, 3);
    rig.place(0, C - 5 + 0.5, C + 4.5);
    const { host, predicted } = playAndPredict(rig, 3 * TICK_RATE);
    expect(host.x).toBeGreaterThanOrEqual(C - 3);
    expect(host.x).toBeLessThan(C - 2);
    expect(host.y).toBeLessThan(C + 4); // it turned and went up
    expect(predicted).toEqual(host);
  });

  it("belt carry end walkable: set down at the end of a line onto ground, and stops", () => {
    const rig = createRig(1);
    row(rig, C - 11, C - 6, C + 4, 0);
    rig.place(0, C - 8 + 0.5, C + 4.5);
    const { host, predicted } = playAndPredict(rig, 6 * TICK_RATE);
    // The belt's last tile is C-6; the player left it and then stood still on ground past it.
    expect(host.x).toBeGreaterThanOrEqual(C - 5);
    const again = at(rig).x;
    rig.run(TICK_RATE);
    expect(at(rig).x).toBe(again);
    expect(predicted).toEqual(host);
  });

  it("belt carry end blocked: a line into the pit stops the player at the edge", () => {
    const rig = createRig(1);
    row(rig, C - 8, C - 2, C, 0); // the last belt points into the pit tile (C-1, C)
    rig.place(0, C - 6 + 0.5, C + 0.5);
    const { host, predicted } = playAndPredict(rig, 6 * TICK_RATE);
    expect(host.x).toBeLessThanOrEqual(C - 1 - TUNING.playerHalf);
    expect(host.x).toBeGreaterThan(C - 1 - TUNING.playerHalf - 0.01);
    expect(predicted).toEqual(host);
  });

  it("belt carry end blocked: a mine, water or a tree stops the player too", () => {
    // A mine.
    const a = createRig(1);
    row(a, C - 11, C - 6, C + 4, 0);
    a.put("mine", C - 5, C + 4, 0);
    a.place(0, C - 8 + 0.5, C + 4.5);
    const ra = playAndPredict(a, 6 * TICK_RATE);
    expect(ra.host.x).toBeLessThanOrEqual(C - 5 - TUNING.playerHalf);
    expect(ra.host.x).toBeGreaterThan(C - 5 - TUNING.playerHalf - 0.01);
    expect(ra.predicted).toEqual(ra.host);
    // A tree.
    const b = createRig(1);
    row(b, C - 11, C - 6, C + 4, 0);
    b.plant(C - 5, C + 4);
    b.place(0, C - 8 + 0.5, C + 4.5);
    const rb = playAndPredict(b, 6 * TICK_RATE);
    expect(rb.host.x).toBeLessThanOrEqual(C - 5 - TUNING.playerHalf);
    expect(rb.host.x).toBeGreaterThan(C - 5 - TUNING.playerHalf - 0.01);
    expect(rb.predicted).toEqual(rb.host);
    // Water: the map edge is the same rule (off the map is blocked).
    const w = createRig(1, { config: { side: 64 } });
    const edge = w.state.settings.side - 1;
    row(w, edge - 5, edge, 3, 0);
    w.place(0, edge - 5 + 0.5, 3.5);
    for (let i = 0; i < 6 * TICK_RATE; i++) w.step([STILL]);
    expect(at(w).x).toBeLessThanOrEqual(edge + 1 - TUNING.playerHalf);
    expect(isBlocked(w.state, edge + 1, 3)).toBe(true);
  });

  it("belt carry no walk count: 10 seconds carried, no input, adds 0 to walk", () => {
    const rig = createRig(1);
    row(rig, C - 11, C - 2, C + 4, 0);
    rig.place(0, C - 11 + 0.5, C + 4.5);
    rig.run(10 * TICK_RATE, [STILL]);
    expect(at(rig).x).toBeGreaterThan(C - 11 + 5); // it was carried a good way
    expect(rig.state.samples.cur.p0).toEqual({ act: 0, walk: 0 });
    expect(rig.state.samples.players).toEqual({});
  });

  it("belt carry players and items: two carried players move together; items keep their rate", () => {
    const rig = createRig(2);
    row(rig, C - 11, C - 2, C, 0);
    for (let x = C - 11; x <= C - 2; x++) rig.fill(x, C, [["iron-ore", TUNING.beltCap]]);
    rig.place(0, C - 10 + 0.5, C + 0.5);
    rig.place(1, C - 9 + 0.5, C + 0.5);
    const gap = at(rig).x - must(rig.state.players.p1).x;
    rig.run(TICK_RATE * 2, [STILL, STILL]);
    const p0 = at(rig);
    const p1 = must(rig.state.players.p1);
    expect(p0.x).toBeGreaterThan(C - 10 + 0.5 + 3);
    expect(p1.x).toBeGreaterThan(C - 9 + 0.5 + 3);
    expect(p1.x - p0.x).toBeCloseTo(-gap, 1); // still a tile apart
    expect(rig.state.money).toBe((60 / BELT_GAP) * 100); // items passed under them, 7.5 a second
  });

  it("belts placed by action change the world only (no event), and the carry is predicted from it", () => {
    const host = createRig(1);
    host.place(0, C - 8 + 0.5, C + 4.5);
    host.give(0, "belt", 3);
    const events = [-8, -7, -6].flatMap((dx) =>
      host.act(0, { type: "place", slot: 0, item: "belt", x: C + dx, y: C + 4, rot: 0 }),
    );
    expect(events).toEqual([]);
    const buildings = () =>
      Object.values(host.world.chunks).flatMap((d) => Object.values(d.b ?? {}));
    expect(buildings()).toHaveLength(3);
    const snapshot = snapshotOf(host.head);
    const start = structuredClone(host.head);
    const controls = Array.from({ length: 10 }, () => STILL);
    host.run(10, controls);
    const predicted = must(predictFrom(snapshot, 0, controls, start, host.world));
    expect(predicted).toEqual({ x: at(host).x, y: at(host).y });
    expect(predicted.x).toBeGreaterThan(C - 8 + 0.5);
    // Removed again: the world forgets it.
    host.act(0, { type: "remove", x: C - 8, y: C + 4 });
    expect(buildings()).toHaveLength(2);
  });

  it("belt carry paused: in phase shift a player on a belt does not move", () => {
    const rig = createRig(1);
    row(rig, C - 11, C - 2, C + 4, 0);
    rig.place(0, C - 8 + 0.5, C + 4.5);
    rig.state.phase = "shift";
    const x0 = at(rig).x;
    rig.run(TICK_RATE, [STILL]);
    expect(at(rig).x).toBe(x0);
  });

  it("belt placed under a player: a belt can go on a player's tile, a mine cannot", () => {
    const rig = createRig(1);
    rig.place(0, C - 6 + 0.5, C + 4.5);
    rig.give(0, "belt", 1);
    rig.give(0, "mine", 1);
    // A mine needs ore, so the refusal that matters here is the one about the player.
    expect(() =>
      rig.act(0, { type: "place", slot: 1, item: "mine", x: C - 6, y: C + 4, rot: 0 }),
    ).toThrow("Someone is standing there.");
    rig.act(0, { type: "place", slot: 0, item: "belt", x: C - 6, y: C + 4, rot: 0 });
    expect(rig.beltAt(C - 6, C + 4)).toEqual({ q: [] });
  });

  describe("belt carry cancels work", () => {
    /** An ore tile, a free tile beside it to stand on, and a free tile beyond that to be carried to. */
    function setup(rig: Rig) {
      const ore = must(rig.find((t) => t.ore === "iron-ore"));
      for (const [dx, dy] of DIRS) {
        const g = { x: ore.x - dx, y: ore.y - dy };
        for (let rot = 0; rot < 4; rot++) {
          const [rx, ry] = DIRS[rot] as readonly [number, number];
          if (rx === dx && ry === dy) continue; // not towards the ore
          const next = { x: g.x + rx, y: g.y + ry };
          if (
            !isBlocked(rig.state, g.x, g.y) &&
            !isBlocked(rig.state, next.x, next.y) &&
            tileAt(rig.state, g.x, g.y).ore === null
          ) {
            return { ore, g, next, rot: rot as Rot };
          }
        }
      }
      throw new Error("no spot");
    }

    it("the first carrying tick ends the job and no ore is taken", () => {
      const rig = createRig(1);
      const { ore, g, rot } = setup(rig);
      rig.put("belt", g.x, g.y, rot);
      rig.place(0, g.x + 0.5, g.y + 0.5);
      rig.act(0, { type: "work", x: ore.x, y: ore.y });
      expect(at(rig).job).not.toBeNull();
      rig.run(TUNING.handMineSeconds * TICK_RATE + 5, [STILL]);
      expect(at(rig).job).toBeNull();
      expect(rig.events.some((e) => e.t === "gain")).toBe(false);
    });

    it("a player held still at the end of a line keeps mining", () => {
      const rig = createRig(1);
      const { ore, g, next, rot } = setup(rig);
      rig.put("belt", g.x, g.y, rot);
      rig.plant(next.x, next.y); // the next tile is a tree
      // Flush against the tree, so the carry has nowhere to go.
      const [rx, ry] = DIRS[rot] as readonly [number, number];
      const flush = (dir: number, tile: number): number =>
        dir > 0
          ? Math.floor((tile + 1 - TUNING.playerHalf) * 256) / 256
          : tile + TUNING.playerHalf + 0.01;
      rig.place(0, rx !== 0 ? flush(rx, g.x) : g.x + 0.5, ry !== 0 ? flush(ry, g.y) : g.y + 0.5);
      rig.act(0, { type: "work", x: ore.x, y: ore.y });
      rig.run(TUNING.handMineSeconds * TICK_RATE + 5, [STILL]);
      expect(rig.events.some((e) => e.t === "gain")).toBe(true);
    });
  });
});
