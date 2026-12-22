/** The chained hand crafting queue (d146, d176): groups, due items, cancel cascades, conservation. */
import { describe, expect, it } from "vitest";
import { canQueue, dueOf, inputCounts, maxCraftable, supply } from "./craft";
import { countItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { parseAction } from "./parse";
import { recipeOf } from "./recipes";
import { applyEventTo } from "./sync";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import type { Action, CraftGroup, PlayerState } from "./types";

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const me = (rig: Rig, seat = 0): PlayerState => must(rig.state.players[must(rig.ids[seat])]);
const count = (rig: Rig, item: ItemId) => countItem(me(rig).inv, item);
const stone = (n = 20): Slot => ({ item: "stone", n });

const make = (recipe: string, n = 1): Action => ({ type: "craft", recipe, n });
const cancel = (group: number, recipe: string, all = false): Action => ({
  type: "cancelCraft",
  group,
  recipe,
  all,
});

/** What an item is worth in raw units: every recipe has the same value in as out. */
const WORTH: Record<ItemId, number> = {
  wood: 2,
  plank: 1,
  "iron-ore": 1,
  coal: 1,
  "iron-plate": 2,
  gear: 2,
  belt: 3,
  mine: 15,
  chest: 4,
  "copper-ore": 1,
  stone: 1,
  sapling: 1,
  splitter: 16,
  arm: 8,
  "copper-plate": 2,
  brick: 3,
  wire: 1,
  crate: 3,
  motor: 4,
  "machine-kit": 10,
  smelter: 30,
  "crafter-1": 45,
  "crafter-2": 95,
  "crafter-3": 115,
  axe: 4,
  pickaxe: 6,
};

/** Inventory plus the inputs held by the queue. A craft turns held inputs into the same worth. */
function worth(rig: Rig): number {
  const p = me(rig);
  let total = 0;
  for (const s of p.inv) if (s) total += s.n * WORTH[s.item];
  for (const g of p.craft) {
    const r = must(recipeOf(g.recipe));
    r.inputs.forEach((input, i) => {
      total += (g.held[i] as number) * WORTH[input.item];
    });
  }
  return total;
}

/** The invariants of the queue, and that nothing was lost or made up since `v0`. */
function check(rig: Rig, v0: number): void {
  const p = me(rig);
  expect(p.craft.length).toBeLessThanOrEqual(TUNING.craftQueueMax);
  p.craft.forEach((g, i) => {
    const r = must(recipeOf(g.recipe));
    expect(g.n).toBeGreaterThanOrEqual(1);
    expect(g.held).toHaveLength(r.inputs.length);
    r.inputs.forEach((input, k) => {
      expect(g.held[k]).toBeGreaterThanOrEqual(0);
      expect(g.held[k]).toBeLessThanOrEqual(g.n * input.n);
    });
    if (i === 0) expect(dueOf(g)).toEqual(r.inputs.map(() => 0));
    if (i > 0) expect(g.recipe).not.toBe(p.craft[i - 1]?.recipe);
  });
  expect(worth(rig)).toBe(v0);
}

/** Steps until the queue is empty, checking every tick. Returns the ticks it took. */
function finish(rig: Rig, v0: number, cap = 3000): number {
  let ticks = 0;
  while (me(rig).craft.length > 0) {
    if (ticks >= cap) throw new Error("the queue never finished");
    rig.step();
    ticks += 1;
    check(rig, v0);
  }
  return ticks;
}

/** Wood for 20 planks, plates for 20 gears: plank 10, gear 20, belt 10, mine 1 queued at once. */
function chain(): { rig: Rig; v0: number } {
  const rig = createRig(1);
  rig.give(0, "wood", 10);
  rig.give(0, "iron-plate", 20);
  const v0 = worth(rig);
  rig.act(0, make("plank", 10));
  rig.act(0, make("gear", 10));
  rig.act(0, make("gear", 10));
  rig.act(0, make("belt", 10));
  rig.act(0, make("mine", 1));
  return { rig, v0 };
}

const shape = (rig: Rig) => me(rig).craft.map((g) => [g.recipe, g.n]);

describe("queueing a craft", () => {
  it("20 planks, 20 gears and 20 belts queued at once end in exactly 20 belts", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 10);
    rig.give(0, "iron-plate", 20);
    const v0 = worth(rig);
    rig.act(0, make("plank", 10));
    rig.act(0, make("gear", 10));
    rig.act(0, make("gear", 10));
    rig.act(0, make("belt", 10));
    rig.act(0, make("belt", 10));
    expect(shape(rig)).toEqual([
      ["plank", 10],
      ["gear", 20],
      ["belt", 20],
    ]);
    // The inventory has no planks or gears: the belts wait for the earlier groups' output.
    expect(me(rig).craft[2]?.held).toEqual([0, 0]);
    expect(dueOf(must(me(rig).craft[2]))).toEqual([20, 20]);
    expect(count(rig, "wood") + count(rig, "iron-plate")).toBe(0);
    const ticks = finish(rig, v0);
    expect(ticks).toBe(50 * 15);
    expect(count(rig, "belt")).toBe(20);
    expect(count(rig, "plank")).toBe(0);
    expect(count(rig, "gear")).toBe(0);
    expect(count(rig, "iron-plate")).toBe(0);
    expect(count(rig, "wood")).toBe(0);
  });

  it("a tap is one craft", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 5);
    const events = rig.act(0, make("plank"));
    expect(shape(rig)).toEqual([["plank", 1]]);
    expect(count(rig, "wood")).toBe(4);
    expect(events.map((e) => e.t)).toEqual(["craft"]);
  });

  it("a hold queues n, or as many as can be made", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 15);
    rig.act(0, make("plank", 10));
    expect(shape(rig)).toEqual([["plank", 10]]);
    expect(count(rig, "wood")).toBe(5);

    const few = createRig(1);
    few.give(0, "wood", 3);
    few.act(0, make("plank", 10));
    expect(shape(few)).toEqual([["plank", 3]]);
    expect(count(few, "wood")).toBe(0);
  });

  it("refuses when nothing can be made, changing nothing", () => {
    const rig = createRig(1);
    rig.give(0, "stone", 3);
    const before = rig.copy();
    const n = rig.events.length;
    expect(() => rig.act(0, make("plank", 10))).toThrow("Not enough items.");
    expect(rig.state).toEqual(before);
    expect(rig.events).toHaveLength(n);
  });

  it("merges into the last group when the recipe is the same", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 5);
    rig.give(0, "iron-plate", 2);
    rig.act(0, make("plank", 2));
    rig.act(0, make("plank", 1));
    expect(shape(rig)).toEqual([["plank", 3]]);
    expect(me(rig).craft[0]?.held).toEqual([3]);
    rig.act(0, make("gear"));
    rig.act(0, make("plank"));
    expect(shape(rig)).toEqual([
      ["plank", 3],
      ["gear", 1],
      ["plank", 1],
    ]);
  });

  it("refuses an 11th group, but still merges into the last one", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 6);
    rig.give(0, "iron-plate", 12);
    const v0 = worth(rig);
    for (let i = 0; i < 5; i++) {
      rig.act(0, make("plank"));
      rig.act(0, make("gear"));
    }
    expect(me(rig).craft).toHaveLength(10);
    const before = rig.copy();
    expect(() => rig.act(0, make("plank"))).toThrow("The queue is full.");
    expect(rig.state).toEqual(before);
    rig.act(0, make("gear"));
    expect(me(rig).craft).toHaveLength(10);
    expect(me(rig).craft[9]?.n).toBe(2);
    check(rig, v0);
    finish(rig, v0);
    expect([count(rig, "plank"), count(rig, "gear")]).toEqual([10, 6]);
  });

  it("allows more than 10 crafts in one group", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 20);
    rig.act(0, make("plank", 10));
    rig.act(0, make("plank", 10));
    expect(shape(rig)).toEqual([["plank", 20]]);
  });

  it("takes from the inventory first and leaves the rest due", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 10);
    rig.give(0, "plank", 3);
    rig.give(0, "gear", 5);
    const v0 = worth(rig);
    rig.act(0, make("plank", 10));
    rig.act(0, make("belt", 5));
    const belt = must(me(rig).craft[1]);
    expect(belt.held).toEqual([3, 5]);
    expect(dueOf(belt)).toEqual([2, 0]);
    expect(count(rig, "plank")).toBe(0);
    expect(count(rig, "gear")).toBe(0);
    finish(rig, v0);
    // 3 + 20 planks in all, 5 go into the belts.
    expect([count(rig, "belt"), count(rig, "plank"), count(rig, "gear")]).toEqual([5, 18, 0]);
  });

  it("cannot take what an earlier group already promised", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, make("plank", 1)); // 2 planks to come
    expect(() => rig.act(0, make("belt", 5))).toThrow("Not enough items."); // no gears
    rig.give(0, "gear", 4);
    rig.act(0, make("belt", 5)); // 2 planks, 4 gears: 2 belts
    expect(me(rig).craft.map((g) => [g.recipe, g.n])).toEqual([
      ["plank", 1],
      ["belt", 2],
    ]);
    rig.give(0, "gear", 4);
    expect(() => rig.act(0, make("belt"))).toThrow("Not enough items.");
  });

  it("a queued craft leaves a running job alone (d179)", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    me(rig).job = { kind: "mine", x: 0, y: 0, left: 10 };
    expect(() => rig.act(0, make("gear"))).toThrow("Not enough items.");
    expect(me(rig).job).not.toBeNull();
    rig.act(0, make("plank"));
    expect(me(rig).job).toEqual({ kind: "mine", x: 0, y: 0, left: 10 });
  });
});

describe("inputCounts (the have/need of the crafting list)", () => {
  it("counts the inventory against one craft, short ones marked", () => {
    const rig = createRig(1);
    rig.give(0, "iron-ore", 1);
    expect(inputCounts(me(rig), "iron-plate")).toEqual([
      { item: "iron-ore", need: 1, have: 1, short: false },
      { item: "coal", need: 1, have: 0, short: true },
    ]);
    rig.give(0, "plank", 3);
    expect(inputCounts(me(rig), "mine").map((c) => [c.item, c.have, c.need, c.short])).toEqual([
      ["plank", 3, 5, true],
      ["gear", 0, 5, true],
    ]);
    expect(inputCounts(me(rig), "nope")).toEqual([]);
  });

  it("counts the way the queue does: inventory plus output still due, minus what is claimed", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.act(0, make("plank", 2)); // 4 planks to come
    expect(count(rig, "wood")).toBe(0);
    // A belt needs a plank and a gear: the planks are promised, the gears are not.
    expect(inputCounts(me(rig), "belt").map((c) => [c.item, c.have, c.short])).toEqual([
      ["plank", 4, false],
      ["gear", 0, true],
    ]);
    // It agrees with maxCraftable: short exactly when not even one craft can be made from it.
    for (const r of ["plank", "iron-plate", "gear", "belt", "mine"]) {
      const short = inputCounts(me(rig), r).some((c) => c.short);
      expect(short).toBe(maxCraftable(me(rig), r) < 1);
    }
    // Queued belts claim planks: the next belt sees the claim.
    rig.give(0, "gear", 1);
    rig.act(0, make("belt", 1));
    expect(inputCounts(me(rig), "belt")[0]).toMatchObject({ item: "plank", have: 3, short: false });
  });
});

describe("the helpers the crafting view uses", () => {
  it("supply, maxCraftable and canQueue see inventory, held items and promised outputs", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 4);
    rig.give(0, "gear", 3);
    const p = me(rig);
    expect(supply(p.craft, "plank")).toBe(0);
    expect(maxCraftable(p, "plank")).toBe(4);
    expect(maxCraftable(p, "belt")).toBe(0);
    expect(canQueue(p, "belt")).toBe(false);
    expect(canQueue(p, "plank")).toBe(true);
    expect(maxCraftable(p, "nonsense")).toBe(0);
    expect(canQueue(p, "nonsense")).toBe(false);
    rig.act(0, make("plank", 4)); // 8 planks to come
    expect(supply(p.craft, "plank")).toBe(8);
    expect(supply(p.craft, "wood")).toBe(0);
    expect(maxCraftable(p, "belt")).toBe(3);
    rig.act(0, make("belt", 2));
    expect(supply(p.craft, "plank")).toBe(6);
    expect(supply(p.craft, "belt")).toBe(2);
    expect(maxCraftable(p, "belt")).toBe(1);
  });

  it("canQueue is false for a new group when the queue is full", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 7);
    rig.give(0, "iron-plate", 10);
    for (let i = 0; i < 5; i++) {
      rig.act(0, make("plank"));
      rig.act(0, make("gear"));
    }
    const p = me(rig);
    expect(canQueue(p, "plank")).toBe(false);
    rig.give(0, "iron-plate", 2);
    expect(canQueue(p, "gear")).toBe(true); // merges into the last group
  });
});

describe("running the chain", () => {
  it("hands a finished craft's output to a later group first, the rest to the inventory", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.give(0, "gear", 1);
    const v0 = worth(rig);
    rig.act(0, make("plank"));
    rig.act(0, make("belt"));
    rig.run(14);
    const done = rig.step();
    expect(done.map((e) => e.t)).toEqual(["gain", "craft"]);
    expect(done.find((e) => e.t === "gain")).toEqual({
      t: "gain",
      p: "p0",
      items: [{ item: "plank", n: 1 }], // only what reached the inventory: the other went to the belt
    });
    expect(count(rig, "plank")).toBe(1);
    expect(me(rig).craft).toEqual([{ recipe: "belt", n: 1, left: 15, held: [1, 1] }]);
    check(rig, v0);
    finish(rig, v0);
    expect(count(rig, "belt")).toBe(1);
  });

  it("a hand-over that needs no room works with a full inventory", () => {
    const rig = createRig(1);
    const inv = me(rig).inv;
    for (let i = 0; i < 13; i++) inv[i] = stone();
    inv[13] = { item: "wood", n: 1 };
    inv[14] = { item: "gear", n: 2 };
    rig.act(0, make("plank"));
    rig.act(0, make("belt", 2));
    inv[13] = stone();
    inv[14] = stone();
    rig.run(14);
    const done = rig.step();
    expect(done.map((e) => e.t)).toEqual(["craft"]);
    expect(count(rig, "plank")).toBe(0);
    expect(me(rig).craft).toEqual([{ recipe: "belt", n: 2, left: 15, held: [2, 2] }]);
  });

  it("a group with several crafts counts down one craft at a time", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    rig.act(0, make("plank", 3));
    rig.run(15);
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 2, left: 15, held: [2] }]);
    expect(count(rig, "plank")).toBe(2);
    rig.run(30);
    expect(me(rig).craft).toEqual([]);
    expect(count(rig, "plank")).toBe(6);
  });
});

/**
 * Plank 1 is finished (output 2) and belt 1 waits for one of them; the inventory has no room
 * for the other one. Slot 13 gets a stone, slot 14 holds 19 gears.
 */
function waiting(): { rig: Rig; v0: number } {
  const rig = createRig(1);
  const inv = me(rig).inv;
  for (let i = 0; i < 13; i++) inv[i] = stone();
  inv[13] = { item: "wood", n: 1 };
  inv[14] = { item: "gear", n: 20 };
  rig.act(0, make("plank"));
  rig.act(0, make("belt"));
  inv[13] = stone();
  const v0 = worth(rig);
  rig.run(15);
  return { rig, v0 };
}

describe("waiting for room", () => {
  it("changes nothing while the rest of the output does not fit", () => {
    const { rig, v0 } = waiting();
    const q = structuredClone(me(rig).craft);
    expect(q[0]).toEqual({ recipe: "plank", n: 1, left: 0, held: [1] });
    expect(q[1]).toEqual({ recipe: "belt", n: 1, left: 15, held: [0, 1] });
    expect(rig.run(40)).toEqual([]);
    expect(me(rig).craft).toEqual(q);
    expect(count(rig, "plank")).toBe(0);
    check(rig, v0);
  });

  it("finishes after room is made, handing one plank over and keeping one", () => {
    const { rig, v0 } = waiting();
    rig.run(5);
    me(rig).inv[13] = null; // the stone that was there is gone: 20 less
    const events = rig.step();
    expect(events.map((e) => e.t)).toEqual(["gain", "craft"]);
    expect(count(rig, "plank")).toBe(1);
    expect(me(rig).craft).toEqual([{ recipe: "belt", n: 1, left: 15, held: [1, 1] }]);
    check(rig, v0 - 20);
    me(rig).inv[0] = null; // room for the belt
    finish(rig, v0 - 40);
    expect(count(rig, "belt")).toBe(1);
  });

  it("a waiting head cannot be cancelled below one craft", () => {
    const { rig } = waiting();
    const before = rig.copy();
    const n = rig.events.length;
    expect(() => rig.act(0, cancel(0, "plank"))).toThrow("That craft is done. Make room for it.");
    expect(() => rig.act(0, cancel(0, "plank", true))).toThrow(
      "That craft is done. Make room for it.",
    );
    expect(rig.state).toEqual(before);
    expect(rig.events).toHaveLength(n);
  });

  it("cancel all drops what depends on it and leaves the waiting head", () => {
    const { rig, v0 } = waiting();
    const events = rig.act(0, { type: "cancelCraft" });
    expect(events.map((e) => e.t)).toEqual(["craft"]);
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 1, left: 0, held: [1] }]);
    expect(count(rig, "gear")).toBe(20);
    check(rig, v0);
    expect(rig.act(0, { type: "cancelCraft" })).toEqual([]);
  });

  it("a waiting head with more crafts keeps one when the group is cancelled", () => {
    const rig = createRig(1);
    const inv = me(rig).inv;
    for (let i = 0; i < 12; i++) inv[i] = stone();
    inv[12] = { item: "plank", n: 20 };
    inv[13] = { item: "wood", n: 3 };
    rig.act(0, make("plank", 3));
    inv[13] = stone();
    inv[14] = stone();
    rig.run(15);
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 3, left: 0, held: [3] }]);
    inv[14] = null; // room for the two refunded wood, not for the planks (no step runs)
    rig.act(0, cancel(0, "plank", true));
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 1, left: 0, held: [1] }]);
    expect(count(rig, "wood")).toBe(2);
  });
});

describe("cancelling in the middle of a chain", () => {
  it("one craft of a group with spare output changes nothing else", () => {
    const { rig, v0 } = chain();
    const events = rig.act(0, cancel(1, "gear"));
    expect(events.map((e) => e.t)).toEqual(["craft"]);
    expect(shape(rig)).toEqual([
      ["plank", 10],
      ["gear", 19],
      ["belt", 10],
      ["mine", 1],
    ]);
    expect(count(rig, "iron-plate")).toBe(1);
    check(rig, v0);
  });

  it("cascades as little as possible, step by step", () => {
    const { rig, v0 } = chain();
    for (let i = 0; i < 5; i++) rig.act(0, cancel(1, "gear")); // 15 gears: all still covered
    expect(shape(rig)).toEqual([
      ["plank", 10],
      ["gear", 15],
      ["belt", 10],
      ["mine", 1],
    ]);
    rig.act(0, cancel(1, "gear")); // 14: the mine (5 gears) no longer fits, the belts do
    expect(shape(rig)).toEqual([
      ["plank", 10],
      ["gear", 14],
      ["belt", 10],
    ]);
    expect(count(rig, "iron-plate")).toBe(6);
    check(rig, v0);
    finish(rig, v0);
    expect([count(rig, "belt"), count(rig, "plank"), count(rig, "gear")]).toEqual([10, 10, 4]);
    expect(count(rig, "mine")).toBe(0);
  });

  it("a whole group in the middle takes its dependents with it", () => {
    const { rig, v0 } = chain();
    rig.act(0, cancel(1, "gear", true));
    expect(shape(rig)).toEqual([["plank", 10]]);
    expect(count(rig, "iron-plate")).toBe(20);
    check(rig, v0);
    finish(rig, v0);
    expect(count(rig, "plank")).toBe(20);
    expect(count(rig, "belt")).toBe(0);
  });

  it("the first group: its dependents go, the independent group stays", () => {
    const { rig, v0 } = chain();
    rig.run(20); // one craft is done and handed its 2 planks to the belts
    check(rig, v0);
    rig.act(0, cancel(0, "plank", true));
    // The belts keep the 2 planks they hold (the gears still come); the mine needs more.
    expect(shape(rig)).toEqual([
      ["gear", 20],
      ["belt", 2],
    ]);
    expect(count(rig, "wood")).toBe(9);
    check(rig, v0);
    finish(rig, v0);
    expect([count(rig, "gear"), count(rig, "plank"), count(rig, "belt")]).toEqual([18, 0, 2]);
  });

  it("a dependent that holds inventory items gives them back", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 10);
    rig.give(0, "gear", 5);
    const v0 = worth(rig);
    rig.act(0, make("plank", 10));
    rig.act(0, make("belt", 10)); // 5: the gears run out
    expect(me(rig).craft[1]).toMatchObject({ n: 5, held: [0, 5] });
    rig.act(0, cancel(0, "plank", true));
    expect(me(rig).craft).toEqual([]);
    expect(count(rig, "wood")).toBe(10);
    expect(count(rig, "gear")).toBe(5);
    check(rig, v0);
  });

  it("a cut leaves what the dependent still has covered", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 10);
    rig.give(0, "gear", 5);
    const v0 = worth(rig);
    rig.act(0, make("plank", 10));
    rig.act(0, make("belt", 10));
    rig.act(0, cancel(1, "belt")); // one belt less: one gear back, one plank less due
    expect(me(rig).craft[1]).toMatchObject({ n: 4, held: [0, 4] });
    expect(count(rig, "gear")).toBe(1);
    rig.act(0, cancel(0, "plank")); // 18 planks left, 4 due: untouched
    expect(shape(rig)).toEqual([
      ["plank", 9],
      ["belt", 4],
    ]);
    check(rig, v0);
    finish(rig, v0);
    expect([count(rig, "belt"), count(rig, "plank"), count(rig, "gear")]).toEqual([4, 14, 1]);
  });

  it("merges neighbours that end up with the same recipe", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 5);
    rig.give(0, "iron-plate", 2);
    const v0 = worth(rig);
    rig.act(0, make("plank", 2));
    rig.act(0, make("gear"));
    rig.act(0, make("plank", 3));
    rig.run(3);
    rig.act(0, cancel(1, "gear", true));
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 5, left: 12, held: [5] }]);
    expect(count(rig, "iron-plate")).toBe(2);
    check(rig, v0);
    finish(rig, v0);
    expect(count(rig, "plank")).toBe(10);
  });

  it("cancel all refunds everything, the running craft too", () => {
    const { rig, v0 } = chain();
    rig.run(7);
    const events = rig.act(0, { type: "cancelCraft" });
    expect(events.map((e) => e.t)).toEqual(["craft"]);
    expect(me(rig).craft).toEqual([]);
    expect(count(rig, "wood")).toBe(10);
    expect(count(rig, "iron-plate")).toBe(20);
    check(rig, v0);
  });

  it("refuses with 'Make room first' when the refund does not fit, changing nothing", () => {
    const { rig } = chain();
    rig.run(5);
    const inv = me(rig).inv;
    for (let i = 0; i < 15; i++) inv[i] = stone();
    const before = rig.copy();
    const n = rig.events.length;
    expect(() => rig.act(0, cancel(1, "gear", true))).toThrow("Make room first");
    expect(() => rig.act(0, { type: "cancelCraft" })).toThrow("Make room first");
    expect(rig.state).toEqual(before);
    expect(rig.events).toHaveLength(n);
  });

  it("works with exactly enough room", () => {
    const { rig, v0 } = chain();
    const inv = me(rig).inv;
    for (let i = 0; i < 14; i++) inv[i] = stone();
    const stones = 14 * 20;
    rig.act(0, cancel(1, "gear", true)); // 20 plates: one slot
    expect(count(rig, "iron-plate")).toBe(20);
    expect(count(rig, "stone")).toBe(stones);
    expect(worth(rig)).toBe(v0 + stones);
  });

  it("refuses a group that changed since it was shown", () => {
    const { rig } = chain();
    const before = rig.copy();
    const n = rig.events.length;
    expect(() => rig.act(0, cancel(1, "plank"))).toThrow("The queue changed.");
    expect(() => rig.act(0, cancel(9, "gear"))).toThrow("The queue changed.");
    expect(() => rig.act(0, cancel(-1, "gear"))).toThrow("The queue changed.");
    expect(rig.state).toEqual(before);
    expect(rig.events).toHaveLength(n);
  });

  it("cancel all on an empty queue is a silent no-op, and a cancel leaves the job running", () => {
    const rig = createRig(1);
    expect(rig.act(0, { type: "cancelCraft" })).toEqual([]);
    rig.give(0, "wood", 1);
    rig.act(0, make("plank"));
    me(rig).job = { kind: "chop", x: 0, y: 0, left: 5 };
    rig.act(0, cancel(0, "plank"));
    expect(me(rig).job).toEqual({ kind: "chop", x: 0, y: 0, left: 5 });
    expect(me(rig).craft).toEqual([]);
  });
});

describe("events and sync", () => {
  it("the queue event is a copy, and a guest applying it gets the host's queue", () => {
    const { rig } = chain();
    rig.run(20);
    const guest = structuredClone(rig.head);
    const id = must(rig.ids[0]);
    must(guest.players[id]).craft = [];
    const queued = rig.events.filter((e) => e.t === "craft");
    const last = must(queued[queued.length - 1]);
    const after = rig.act(0, cancel(1, "gear"));
    for (const e of after) applyEventTo(guest, e);
    expect(must(guest.players[id]).craft).toEqual(me(rig).craft);
    // The earlier event did not change when the host's queue did.
    if (last.t === "craft") expect(last.q[1]?.n).toBe(20);
    // Applying an event keeps its own arrays: the guest's queue is not the event's.
    const event = must(after.find((e) => e.t === "craft"));
    if (event.t === "craft") {
      const g: CraftGroup = must(event.q[0]);
      applyEventTo(guest, event);
      g.held[0] = 999;
      expect(must(guest.players[id]).craft[0]?.held[0]).not.toBe(999);
      expect(me(rig).craft[0]?.held[0]).not.toBe(999);
    }
  });

  it("the snapshot row still reads the head", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.act(0, make("plank", 2));
    rig.run(5);
    expect(must(me(rig).craft[0]).left).toBe(10);
  });
});

describe("parsing the actions", () => {
  it("craft: a missing n is 1, a whole number from 1 to the hold limit is taken", () => {
    expect(parseAction({ type: "craft", recipe: "plank" })).toEqual({
      type: "craft",
      recipe: "plank",
      n: 1,
    });
    expect(parseAction({ type: "craft", recipe: "plank", n: 10 })).toEqual({
      type: "craft",
      recipe: "plank",
      n: 10,
    });
    expect(parseAction({ type: "craft", recipe: "plank", n: TUNING.craftHold })).toMatchObject({
      n: 10,
    });
  });

  it("craft: refuses n that is not a whole number from 1 to 10", () => {
    for (const n of [0, -1, 11, 1.5, "3", Number.NaN, Number.POSITIVE_INFINITY, null]) {
      expect(() => parseAction({ type: "craft", recipe: "plank", n })).toThrow();
    }
    expect(() => parseAction({ type: "craft", n: 2 })).toThrow("Unknown recipe.");
  });

  it("cancelCraft: no group is cancel all, a group needs its recipe", () => {
    expect(parseAction({ type: "cancelCraft" })).toEqual({ type: "cancelCraft" });
    expect(parseAction({ type: "cancelCraft", group: 2, recipe: "gear" })).toEqual({
      type: "cancelCraft",
      group: 2,
      recipe: "gear",
      all: false,
    });
    expect(parseAction({ type: "cancelCraft", group: 0, recipe: "plank", all: true })).toEqual({
      type: "cancelCraft",
      group: 0,
      recipe: "plank",
      all: true,
    });
    expect(() => parseAction({ type: "cancelCraft", group: 1 })).toThrow("The queue changed.");
    for (const group of [-1, 1.5, 10, "1", Number.NaN]) {
      expect(() => parseAction({ type: "cancelCraft", group, recipe: "gear" })).toThrow();
    }
  });
});

describe("determinism", () => {
  it("the same inputs give the same state and events on two runs", () => {
    const run = () => {
      const { rig } = chain();
      rig.run(100);
      rig.act(0, cancel(1, "gear"));
      rig.act(0, cancel(0, "plank"));
      rig.run(200);
      rig.act(0, { type: "cancelCraft" });
      rig.run(10);
      return JSON.stringify([rig.state, rig.events]);
    };
    expect(run()).toBe(run());
  });
});
