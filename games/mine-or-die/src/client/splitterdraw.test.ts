/**
 * The items a splitter holds are drawn from the area too (2C, "Belts on guests"): a splitter's held
 * items travel in the chunk (`sp`), and `BeltRuns` gives the renderer what it read from a simulation
 * before: the queue of the splitter tile (item, ticks inside) and each item's lanes. The owner's
 * page and a guest's read the same cache, so both get the same.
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

function scene(): Rig {
  const rig = createRig(1);
  for (let x = X0; x < SPLIT_X; x++) rig.put("belt", x, 70, 0);
  rig.put("splitter", SPLIT_X, 70, 0);
  for (let x = SPLIT_X + 1; x < X0 + 16; x++) {
    rig.put("belt", x, 70, 0);
    rig.put("belt", x, 71, 0);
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

describe("the items inside a splitter", () => {
  it("travel in the chunk and reach the renderer as a queue with lanes", () => {
    const rig = scene();
    rig.run(600);
    const streak: Record<string, number> = {};
    let seen = 0;
    for (let s = 0; s < 400 && seen < 5; s++) {
      rig.run(1);
      const held = rig.splitAt(SPLIT_X, 70)?.q.length ?? 0;
      if (held === 0) continue;
      const cache = createAreaCache();
      applyArea(cache, {
        k: "ch",
        key: KEY,
        ver: 1,
        i: 0,
        n: 1,
        p: fullPart(encodeContent(rig.world, 3, 4, streak)),
      });
      const sim = new BeltRuns();
      sim.advance(1000, cache, cacheView(cache, 12345, SETTINGS));
      const q = sim.tile(KEY, INDEX);
      expect(q, `tick ${rig.tick}`).toBeDefined();
      expect(q?.length).toBe(held);
      const lanes = sim.lanes(KEY, INDEX);
      expect(lanes).toHaveLength(held);
      for (const l of lanes) {
        expect([0, 1]).toContain(l.from);
        expect([0, 1]).toContain(l.to);
      }
      // What the renderer does with them.
      const drawn = insideItems(
        (q ?? []).map((e) => [e[0], sim.drawPos(e)] as const),
        lanes,
      );
      expect(drawn).toHaveLength(held);
      seen += 1;
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("an item is inside for NODE_TICKS on the page, then stands until the area says it is gone", () => {
    const rig = scene();
    rig.run(600);
    const streak: Record<string, number> = {};
    const cache = createAreaCache();
    let ver = 0;
    const push = (): void => {
      applyArea(cache, {
        k: "ch",
        key: KEY,
        ver: ++ver,
        i: 0,
        n: 1,
        p: fullPart(encodeContent(rig.world, 3, 4, streak)),
      });
    };
    for (let s = 0; s < 400 && (rig.splitAt(SPLIT_X, 70)?.q.length ?? 0) === 0; s++) rig.run(1);
    push();
    const sim = new BeltRuns();
    const view = cacheView(cache, 12345, SETTINGS);
    sim.advance(1000, cache, view);
    const first = sim.tile(KEY, INDEX)?.map((e) => sim.drawPos(e)) ?? [];
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((p) => p < NODE_TICKS)).toBe(true);
    // Later ticks, the area unchanged: the item has travelled across, never backwards.
    let was = first[0] as number;
    for (let t = 1; t <= NODE_TICKS + 2; t++) {
      sim.advance(1000 + t * STEP_MS, cache, view);
      const now = sim.tile(KEY, INDEX)?.[0];
      if (!now) break;
      expect(sim.drawPos(now)).toBeGreaterThanOrEqual(was);
      expect(sim.drawPos(now)).toBeLessThanOrEqual(NODE_TICKS);
      was = sim.drawPos(now);
    }
  });
});
