/**
 * Hand crafting of every recipe (spec 3A, "Recipes"): the inputs, the output and the exact ticks,
 * all written out from the table (ticks = ceil(seconds x 30); a smelting recipe also takes 1 coal).
 */
import { describe, expect, it } from "vitest";
import { countItem } from "./inventory";
import type { ItemId } from "./items";
import { createRig } from "./testing";
import { invOf } from "./worldstate";

type Case = [recipe: string, inputs: [ItemId, number][], out: ItemId, outN: number, ticks: number];

const CASES: Case[] = [
  // 3.2 s = 96 ticks
  [
    "iron-plate",
    [
      ["iron-ore", 1],
      ["coal", 1],
    ],
    "iron-plate",
    1,
    96,
  ],
  [
    "copper-plate",
    [
      ["copper-ore", 1],
      ["coal", 1],
    ],
    "copper-plate",
    1,
    96,
  ],
  [
    "brick",
    [
      ["stone", 2],
      ["coal", 1],
    ],
    "brick",
    1,
    96,
  ],
  // 0.5 s = 15 ticks
  ["plank", [["wood", 1]], "plank", 2, 15],
  ["gear", [["iron-plate", 1]], "gear", 1, 15],
  ["wire", [["copper-plate", 1]], "wire", 2, 15],
  [
    "crate",
    [
      ["plank", 1],
      ["iron-plate", 1],
    ],
    "crate",
    1,
    15,
  ],
  // 2 s = 60 ticks, 10 s = 300 ticks
  [
    "motor",
    [
      ["gear", 1],
      ["wire", 2],
    ],
    "motor",
    1,
    60,
  ],
  [
    "machine-kit",
    [
      ["crate", 1],
      ["motor", 1],
      ["brick", 1],
    ],
    "machine-kit",
    1,
    300,
  ],
  // the buildings
  [
    "belt",
    [
      ["plank", 1],
      ["gear", 1],
    ],
    "belt",
    1,
    15,
  ],
  [
    "mine",
    [
      ["plank", 5],
      ["gear", 5],
    ],
    "mine",
    1,
    60,
  ],
  ["chest", [["plank", 4]], "chest", 1, 15],
  [
    "splitter",
    [
      ["plank", 4],
      ["gear", 4],
      ["iron-plate", 2],
    ],
    "splitter",
    1,
    60,
  ],
  [
    "arm",
    [
      ["gear", 2],
      ["plank", 2],
      ["iron-plate", 1],
    ],
    "arm",
    1,
    30,
  ],
  ["smelter", [["brick", 10]], "smelter", 1, 60],
  [
    "crafter-1",
    [
      ["brick", 10],
      ["gear", 5],
      ["wire", 5],
    ],
    "crafter-1",
    1,
    60,
  ],
  [
    "crafter-2",
    [
      ["crafter-1", 1],
      ["motor", 5],
      ["brick", 10],
    ],
    "crafter-2",
    1,
    60,
  ],
  [
    "crafter-3",
    [
      ["crafter-2", 1],
      ["machine-kit", 2],
    ],
    "crafter-3",
    1,
    60,
  ],
];

describe("hand crafting every recipe", () => {
  it.each(CASES)("%s", (recipe, inputs, out, outN, ticks) => {
    const rig = createRig(1);
    for (const [item, n] of inputs) rig.give(0, item, n);
    const start = rig.world.samples.cur.p0?.act ?? 0;
    rig.act(0, { type: "craft", recipe, n: 1 });
    const inv = invOf(rig.world, "p0");
    // the inputs are taken at once
    for (const [item] of inputs) expect(countItem(inv, item)).toBe(0);
    rig.run(ticks - 1);
    expect(countItem(inv, out)).toBe(0);
    rig.run(1);
    expect(countItem(inv, out)).toBe(outN);
    for (const [item] of inputs) if (item !== out) expect(countItem(inv, item)).toBe(0);
    // one finished recipe run is one action
    expect(rig.world.samples.cur.p0?.act).toBe(start + 1);
    expect(rig.head.players.p0?.craft).toEqual([]);
  });

  it("a smelting recipe by hand still needs its coal", () => {
    const rig = createRig(1);
    rig.give(0, "iron-ore", 1);
    expect(() => rig.act(0, { type: "craft", recipe: "iron-plate", n: 1 })).toThrow();
  });
});
