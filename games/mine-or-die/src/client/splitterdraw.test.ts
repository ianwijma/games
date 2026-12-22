/**
 * The items a splitter holds are drawn from the area too (2C, "Belts on guests"). The page draws the
 * crossing itself: an item that leaves the end of a run onto a splitter crosses it in `NODE_TICKS`
 * at tick speed. The area lists only the items standing in a blocked splitter (`sp`), and
 * `BeltRuns` gives the renderer what it read from a simulation before: the queue of the splitter
 * tile (item, ticks inside) and each item's lanes. The owner's page and a guest's read the same
 * cache, so both get the same.
 */
import { describe, expect, it } from "vitest";
import { encodeContent, fullPart } from "../area/chunk";
import { applyArea, cacheView, createAreaCache } from "../area/guest";
import { insideItems } from "../art/pieces";
import { ORE_ITEMS } from "../items";
import { createRig, type Rig } from "../testing";
import { NODE_TICKS } from "../tuning";
import { terrainOf } from "../world";
import { BeltRuns, STEP_MS } from "./beltruns";

const SETTINGS = { side: 128, orePlenty: "normal" as const };
/** Chunk (3, 4) covers x 48..63, y 64..79. */
const X0 = 48;
const KEY = "3,4";
const SPLIT_X = X0 + 8;
const INDEX = (70 % 16) * 16 + (SPLIT_X % 16);

/** Mines on a row of belts into a splitter; with `out` the splitter's two outputs lead on. */
function scene(out: boolean): Rig {
  const rig = createRig(1);
  for (let x = X0; x < SPLIT_X; x++) rig.put("belt", x, 70, 0);
  rig.put("splitter", SPLIT_X, 70, 0);
  if (out) {
    for (let x = SPLIT_X + 1; x < X0 + 16; x++) {
      rig.put("belt", x, 70, 0);
      rig.put("belt", x, 71, 0);
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = X0 + 2 * i;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const c = terrainOf(rig.world, Math.floor((x + dx) / 16), Math.floor((68 + dy) / 16));
      const k = ((68 + dy) % 16) * 16 + ((x + dx) % 16);
      c.overlay[k] = 1;
      c.amount[k] = 60000;
    }
    rig.put("mine", x, 68, 1);
    const mine = rig.mineAt(x, 68);
    if (mine) mine.ore = ORE_ITEMS[0] as never;
  }
  return rig;
}

function pageOf(rig: Rig, streak: Record<string, number>, ver = 1) {
  const cache = createAreaCache();
  applyArea(cache, {
    k: "ch",
    key: KEY,
    ver,
    i: 0,
    n: 1,
    p: fullPart(encodeContent(rig.world, 3, 4, streak)),
  });
  return cache;
}

describe("the items inside a splitter", () => {
  it("those standing in a blocked splitter travel in the chunk and reach the renderer", () => {
    const rig = scene(false);
    rig.run(900);
    const held = rig.splitAt(SPLIT_X, 70)?.q ?? [];
    expect(held.length).toBeGreaterThan(0);
    expect(held.every(([, p]) => p >= NODE_TICKS)).toBe(true);
    const cache = pageOf(rig, {});
    const sim = new BeltRuns();
    sim.advance(1000, cache, cacheView(cache, 12345, SETTINGS));
    const q = sim.tile(KEY, INDEX);
    expect(q?.length).toBe(held.length);
    expect(q?.every((e) => sim.drawPos(e) === NODE_TICKS)).toBe(true);
    const lanes = sim.lanes(KEY, INDEX);
    expect(lanes).toHaveLength(held.length);
    for (const l of lanes) {
      expect([0, 1]).toContain(l.from);
      expect([0, 1]).toContain(l.to);
    }
    const drawn = insideItems(
      (q ?? []).map((e) => [e[0], sim.drawPos(e)] as const),
      lanes,
    );
    expect(drawn).toHaveLength(held.length);
    // Standing, not moving, however long the page looks.
    sim.advance(1000 + 50 * STEP_MS, cache, cacheView(cache, 12345, SETTINGS));
    expect(sim.tile(KEY, INDEX)?.map((e) => sim.drawPos(e))).toEqual(q?.map(() => NODE_TICKS));
  });

  it("an item that leaves a run onto a splitter is drawn crossing it, never backwards", () => {
    const rig = scene(true);
    rig.run(600);
    const streak: Record<string, number> = {};
    const cache = createAreaCache();
    const view = cacheView(cache, 12345, SETTINGS);
    const sim = new BeltRuns();
    let ver = 0;
    let crossings = 0;
    let was: number[] = [];
    for (let t = 0; t < 400; t++) {
      rig.run(1);
      // The owner's cadence: an encode every other tick.
      if (t % 2 === 0) {
        applyArea(cache, {
          k: "ch",
          key: KEY,
          ver: ++ver,
          i: 0,
          n: 1,
          p: fullPart(encodeContent(rig.world, 3, 4, streak)),
        });
      }
      sim.advance(1000 + t * STEP_MS, cache, view);
      sim.tile(KEY, 6 * 16); // the renderer reads the belts before the splitter: the run is stepped
      const now = (sim.tile(KEY, INDEX) ?? []).map((e) => sim.drawPos(e));
      for (const p of now) expect(p).toBeLessThanOrEqual(NODE_TICKS);
      // An item still there is no further back than it was.
      for (const p of now) {
        if (was.length > 0 && p > 0.5) expect(was.some((w) => w <= p + 1e-9)).toBe(true);
      }
      if (now.some((p) => p > 0 && p < NODE_TICKS)) crossings += 1;
      was = now;
    }
    // Items did cross, and the page saw them at tick speed.
    expect(crossings).toBeGreaterThan(5);
  });
});
