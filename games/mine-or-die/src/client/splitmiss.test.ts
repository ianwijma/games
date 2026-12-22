/**
 * How often the owner's sampling misses an item inside a splitter: an item is inside for a few ticks
 * and the area is encoded once per commit, so an item that enters and leaves between two encodes is
 * never in `sp`. Measured with the real rules for a busy splitter and one fed by a single mine. An
 * item is inside 4 ticks (`NODE_TICKS`): sampled every 4 ticks or faster nothing is missed, every 5
 * or 7 about a third to a half is. That is why the page draws crossings itself (`BeltRuns.cross`)
 * and `sp` lists only the items standing in a blocked splitter.
 */
import { describe, expect, it } from "vitest";
import { ORE_ITEMS } from "../items";
import { createRig, type Rig } from "../testing";
import { terrainOf } from "../world";

const X0 = 48;
const SPLIT_X = X0 + 8;

function scene(mines: number): Rig {
  const rig = createRig(1);
  for (let x = X0; x < SPLIT_X; x++) rig.put("belt", x, 70, 0);
  rig.put("splitter", SPLIT_X, 70, 0);
  for (let x = SPLIT_X + 1; x < X0 + 16; x++) {
    rig.put("belt", x, 70, 0);
    rig.put("belt", x, 71, 0);
  }
  for (let i = 0; i < mines; i++) {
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

/** The share of items that were inside the splitter and in no sampled tick, per sampling gap (ticks). */
function missRates(mines: number, gaps: number[]): { items: number; miss: Record<number, number> } {
  const rig = scene(mines);
  rig.run(600);
  // Each tick: the items inside as `entered tick`, seen as p (ticks inside); a new item is p <= 1.
  const inside: number[][] = [];
  const entered: number[] = [];
  const TICKS = 3000;
  for (let t = 0; t < TICKS; t++) {
    rig.run(1);
    const q = rig.splitAt(SPLIT_X, 70)?.q ?? [];
    inside.push(q.map(([, p]) => p));
    // An item first seen with p <= 1 entered on this tick.
    for (const [, p] of q) if (p <= 1) entered.push(t);
  }
  // Present ticks of each item: from its entry until it is gone (p falls back below its last p).
  const spans: [number, number][] = [];
  for (const start of entered) {
    let end = start;
    let last = (inside[start] as number[]).find((p) => p <= 1) as number;
    for (let t = start + 1; t < TICKS; t++) {
      const p = (inside[t] as number[]).find((v) => v >= last && v <= last + 1.5);
      if (p === undefined) break;
      last = p;
      end = t;
    }
    spans.push([start, end]);
  }
  const miss: Record<number, number> = {};
  for (const gap of gaps) {
    let missed = 0;
    for (const [a, b] of spans) {
      let seen = false;
      for (let t = a; t <= b && !seen; t++) if (t % gap === 0) seen = true;
      if (!seen) missed += 1;
    }
    miss[gap] = spans.length > 0 ? missed / spans.length : 0;
  }
  return { items: spans.length, miss };
}

describe("items a splitter's sampling would miss", () => {
  it("measures a busy splitter and a lightly fed one", () => {
    const gaps = [1, 2, 3, 4, 5, 7];
    const busy = missRates(6, gaps);
    const light = missRates(1, gaps);
    console.log("MISS busy", busy.items, JSON.stringify(busy.miss));
    console.log("MISS light", light.items, JSON.stringify(light.miss));
    expect(busy.items).toBeGreaterThan(0);
    expect(light.items).toBeGreaterThan(0);
    expect(busy.miss[1]).toBe(0);
  });
});
