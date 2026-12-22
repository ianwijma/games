/**
 * Arms and machines (spec 3A, "Arms and machines"): what an arm takes up and puts in, the fill
 * limits from a chest, a machine and a belt, taking only the output, never picking what the machine
 * refuses, and nothing lost or made when the target changes under a swinging arm. Numbers are
 * worked by hand in the comments; an arm cycle is about 31 ticks (15 out, 15 back, one to grab).
 */
import { describe, expect, it } from "vitest";
import { outputValid } from "./arm";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { createRig, type Rig } from "./testing";
import type { RecipeId } from "./recipes";
import type { BuildingKind, MachineState } from "./types";
import { buildingAt } from "./world";
import { invOf } from "./worldstate";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const stack = (item: ItemId, n: number): Slot => ({ item, n });
const chestAt = (rig: Rig, x: number): Slot[] => must(rig.chestAt(x, Y));
const chestCount = (rig: Rig, x: number, item: ItemId): number =>
  chestAt(rig, x).reduce((n, s) => n + (s?.item === item ? s.n : 0), 0);

/**
 * Source at X0 (a chest unless `source` says another), an arm at X0 + 1 facing east, and a machine
 * with its corner at X0 + 2 with the recipe chosen. Returns the machine's record.
 */
function line(
  kind: BuildingKind,
  recipe: RecipeId,
  source: "chest" | "belt" | BuildingKind = "chest",
): { rig: Rig; m: MachineState } {
  const rig = createRig(1);
  rig.put(source === "belt" ? "belt" : source === "chest" ? "chest" : source, X0, Y, 0);
  rig.put("arm", X0 + 1, Y, 0);
  rig.put(kind, X0 + 2, Y, 0);
  rig.place(0, X0 + 3.5, Y + 5.5);
  rig.act(0, { type: "machineRecipe", x: X0 + 2, y: Y, recipe });
  return { rig, m: must(rig.machineAt(X0 + 2, Y)) };
}

describe("an arm from a chest fills a machine to 2 crafts' worth and 5 coal", () => {
  it("smelter, iron plate: 2 ore and 5 coal, and the rest stays in the chest", () => {
    const { rig, m } = line("smelter", "iron-plate");
    m.out = 20; // full: nothing is used up, so the slots show the limits
    Object.assign(chestAt(rig, X0), [stack("iron-ore", 10), stack("coal", 10)]);
    rig.run(600); // 7 items at about 31 ticks each is about 220
    expect(m.in).toEqual([2]);
    expect(m.f).toBe(5);
    expect(chestCount(rig, X0, "iron-ore")).toBe(8);
    expect(chestCount(rig, X0, "coal")).toBe(5);
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 0, t: 0 });
  });

  it("smelter, brick: 2 crafts of 2 stone is 4", () => {
    const { rig, m } = line("smelter", "brick");
    m.out = 20;
    Object.assign(chestAt(rig, X0), [stack("stone", 10), stack("coal", 10)]);
    rig.run(600);
    expect(m.in).toEqual([4]);
    expect(m.f).toBe(5);
    expect(chestCount(rig, X0, "stone")).toBe(6);
  });

  it("crafter II, motor: 1 gear x 2 = 2 and 2 wire x 2 = 4", () => {
    const { rig, m } = line("crafter-2", "motor");
    m.out = 20;
    Object.assign(chestAt(rig, X0), [stack("gear", 5), stack("wire", 8)]);
    rig.run(600);
    expect(m.in).toEqual([2, 4]);
    expect(chestCount(rig, X0, "gear")).toBe(3);
    expect(chestCount(rig, X0, "wire")).toBe(4);
  });

  it("crafter III, machine kit: 2 of each of its three inputs", () => {
    const { rig, m } = line("crafter-3", "machine-kit");
    m.out = 20;
    Object.assign(chestAt(rig, X0), [stack("crate", 5), stack("motor", 5), stack("brick", 5)]);
    rig.run(600);
    expect(m.in).toEqual([2, 2, 2]);
    expect(chestCount(rig, X0, "crate")).toBe(3);
    expect(chestCount(rig, X0, "motor")).toBe(3);
    expect(chestCount(rig, X0, "brick")).toBe(3);
  });

  it("from another machine the limit is the same: a crafter takes 2 plates from a smelter, no more", () => {
    const rig = createRig(1);
    rig.put("smelter", X0, Y, 0); // X0..X0+1
    rig.put("arm", X0 + 2, Y, 0); // its back tile X0 + 1 is the smelter's
    rig.put("crafter-1", X0 + 3, Y, 0);
    rig.place(0, X0 + 3.5, Y + 5.5);
    rig.act(0, { type: "machineRecipe", x: X0, y: Y, recipe: "iron-plate" });
    rig.act(0, { type: "machineRecipe", x: X0 + 3, y: Y, recipe: "gear" });
    const smelter = must(rig.machineAt(X0, Y));
    const crafter = must(rig.machineAt(X0 + 3, Y));
    smelter.out = 10;
    crafter.out = 20;
    rig.run(600);
    expect(crafter.in).toEqual([2]);
    expect(smelter.out).toBe(8);
  });
});

describe("an arm from a belt fills a slot up to 20", () => {
  it("a belt that keeps bringing ore fills the slot to 20 and then waits", () => {
    const { rig, m } = line("smelter", "iron-plate", "belt");
    m.out = 20;
    // every tick the belt tile holds an ore ready to go
    for (let i = 0; i < 1000; i++) {
      rig.fill(X0, Y, [["iron-ore", 1]]);
      rig.step();
    }
    expect(m.in).toEqual([20]); // 20 x about 31 ticks is about 620
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 0, t: 0 });
    expect(must(rig.beltAt(X0, Y)).q.map((e) => e[0])).toEqual(["iron-ore"]);
  });

  it("a belt front item the machine refuses is left on the belt", () => {
    const { rig, m } = line("smelter", "iron-plate", "belt");
    rig.fill(X0, Y, [
      ["wood", 1],
      ["iron-ore", 1],
    ]);
    rig.run(200);
    expect(must(rig.beltAt(X0, Y)).q.map((e) => e[0])).toEqual(["wood", "iron-ore"]);
    expect(m.in).toEqual([0]);
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 0, t: 0 });
  });
});

describe("a belt with 13 ore to 1 coal runs a smelter through one arm for 10 minutes", () => {
  /**
   * Feeds `pattern` one item at a time (the next when the belt tile is empty) and takes the
   * smelter's plates as they come, for 18,000 ticks (10 simulated minutes). Returns the plates.
   */
  function tenMinutes(first: ItemId[], repeat: ItemId[]): number {
    const { rig, m } = line("smelter", "iron-plate", "belt");
    let queue = [...first];
    let plates = 0;
    for (let tick = 0; tick < 18_000; tick++) {
      if (must(rig.beltAt(X0, Y)).q.length === 0) {
        if (queue.length === 0) queue = [...repeat];
        rig.fill(X0, Y, [[queue.shift() as ItemId, 1]]);
      }
      rig.step();
      plates += m.out;
      m.out = 0;
    }
    return plates;
  }

  const ore13: ItemId[] = [...Array<ItemId>(13).fill("iron-ore"), "coal"];
  // A craft takes 96 ticks, so 18,000 ticks hold at most floor(18000 / 96) = 187 crafts. Getting
  // the first coal in takes under 400 ticks, so at least floor(17600 / 96) = 183 are done: a
  // deadlock between the slots and the belt would show as far fewer.
  it("13 ore, a coal, 13 ore, a coal ...", () => {
    const plates = tenMinutes([], ore13);
    expect(plates).toBeGreaterThanOrEqual(183);
    expect(plates).toBeLessThanOrEqual(187);
  });

  it("10 ore before the first coal, then 13 to 1", () => {
    const plates = tenMinutes([...Array<ItemId>(10).fill("iron-ore"), "coal"], ore13);
    expect(plates).toBeGreaterThanOrEqual(183);
    expect(plates).toBeLessThanOrEqual(187);
  });
});

describe("an arm takes only the output of a machine", () => {
  it("ore and coal stay in the smelter; the plates go to the chest", () => {
    const rig = createRig(1);
    rig.put("smelter", X0, Y, 0);
    rig.put("arm", X0 + 2, Y, 0);
    rig.put("chest", X0 + 3, Y, 0);
    rig.place(0, X0 + 3.5, Y + 5.5);
    rig.act(0, { type: "machineRecipe", x: X0, y: Y, recipe: "iron-plate" });
    const m = must(rig.machineAt(X0, Y));
    Object.assign(m, { in: [3], f: 2, out: 2 });
    rig.run(400);
    // 3 crafts of 96 ticks are done at 96, 192 and 288, so 2 + 3 plates reached the chest
    expect(chestAt(rig, X0 + 3)).toEqual([stack("iron-plate", 5), null, null]);
    expect(m).toMatchObject({ in: [0], out: 0, f: 1 });
  });

  it("with an empty output the arm stays idle", () => {
    const rig = createRig(1);
    rig.put("crafter-1", X0, Y, 0); // X0..X0+2
    rig.put("arm", X0 + 3, Y, 0);
    rig.put("chest", X0 + 4, Y, 0);
    rig.place(0, X0 + 1.5, Y + 5.5);
    rig.act(0, { type: "machineRecipe", x: X0, y: Y, recipe: "gear" });
    rig.run(100);
    expect(rig.armAt(X0 + 3, Y)).toEqual({ p: 0, t: 0 });
  });
});

describe("an arm never picks an item the machine refuses", () => {
  it("skips a stack that is not wanted and takes the one that is", () => {
    const { rig, m } = line("smelter", "iron-plate");
    Object.assign(chestAt(rig, X0), [stack("wood", 5), stack("iron-ore", 5)]);
    rig.run(300);
    expect(chestCount(rig, X0, "wood")).toBe(5);
    expect(m.in).toEqual([2]); // no coal, so nothing is used up
    expect(chestCount(rig, X0, "iron-ore")).toBe(3);
  });

  it("with nothing wanted it never grabs: no item in its hand, nothing swung", () => {
    const { rig, m } = line("smelter", "iron-plate");
    Object.assign(chestAt(rig, X0), [stack("wood", 5), stack("gear", 3)]);
    for (let i = 0; i < 10; i++) {
      rig.run(20);
      expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 0, t: 0 });
    }
    expect(chestCount(rig, X0, "wood")).toBe(5);
    expect(chestCount(rig, X0, "gear")).toBe(3);
    expect(m.in).toEqual([0]);
  });

  it("a machine with no recipe takes only coal", () => {
    const rig = createRig(1);
    rig.put("chest", X0, Y, 0);
    rig.put("arm", X0 + 1, Y, 0);
    rig.put("smelter", X0 + 2, Y, 0);
    Object.assign(chestAt(rig, X0), [stack("iron-ore", 5), stack("coal", 8)]);
    rig.run(500);
    expect(must(rig.machineAt(X0 + 2, Y))).toMatchObject({ f: 5, in: [], out: 0 });
    expect(chestCount(rig, X0, "iron-ore")).toBe(5);
  });

  it("in front of anything else the arm grabs and holds as in 1C", () => {
    const rig = createRig(1);
    rig.put("chest", X0, Y, 0);
    rig.put("arm", X0 + 1, Y, 0);
    Object.assign(chestAt(rig, X0), [stack("wood", 5)]);
    rig.run(20);
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 2, t: 0, i: "wood" });
  });
});

describe("the target changes under a swinging arm: nothing lost, nothing made", () => {
  /** Every iron ore of the world this test knows about. */
  function ore(rig: Rig, m: MachineState | undefined): number {
    return (
      chestCount(rig, X0, "iron-ore") +
      (rig.armAt(X0 + 1, Y)?.i === "iron-ore" ? 1 : 0) +
      (m ? (m.in[0] ?? 0) + (m.w ? 1 : 0) : 0) +
      countItem(invOf(rig.world, "p0"), "iron-ore") +
      chestCountOr0(rig, X0 + 2)
    );
  }
  const chestCountOr0 = (rig: Rig, x: number): number =>
    rig.chestAt(x, Y)?.reduce((n, s) => n + (s?.item === "iron-ore" ? s.n : 0), 0) ?? 0;

  function swinging(): { rig: Rig; m: MachineState } {
    const { rig, m } = line("smelter", "iron-plate");
    chestAt(rig, X0)[0] = stack("iron-ore", 10);
    rig.run(1);
    expect(rig.armAt(X0 + 1, Y)).toMatchObject({ p: 1, i: "iron-ore" });
    return { rig, m };
  }

  it("given another recipe: the arm holds the ore, and drops it when the recipe is back", () => {
    const { rig, m } = swinging();
    rig.act(0, { type: "machineRecipe", x: X0 + 2, y: Y, recipe: "brick" });
    rig.run(60);
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 2, t: 0, i: "iron-ore" });
    expect(ore(rig, m)).toBe(10);
    rig.act(0, { type: "machineRecipe", x: X0 + 2, y: Y, recipe: "iron-plate" });
    rig.run(2);
    expect(rig.armAt(X0 + 1, Y)).toMatchObject({ p: 3 });
    expect(rig.armAt(X0 + 1, Y)?.i).toBeUndefined();
    expect(must(rig.machineAt(X0 + 2, Y)).in).toEqual([1]);
    expect(ore(rig, rig.machineAt(X0 + 2, Y))).toBe(10);
  });

  it("removed: the arm keeps the ore and drops it into a chest put there later", () => {
    const { rig } = swinging();
    rig.act(0, { type: "remove", x: X0 + 2, y: Y });
    rig.run(60);
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 2, t: 0, i: "iron-ore" });
    expect(ore(rig, undefined)).toBe(10);
    rig.put("chest", X0 + 2, Y, 0);
    rig.run(2);
    expect(chestCountOr0(rig, X0 + 2)).toBe(1);
    expect(ore(rig, undefined)).toBe(10);
  });

  it("replaced by a machine that refuses it: the arm keeps holding", () => {
    const { rig } = swinging();
    rig.act(0, { type: "remove", x: X0 + 2, y: Y });
    rig.put("crafter-1", X0 + 2, Y, 0);
    rig.act(0, { type: "machineRecipe", x: X0 + 2, y: Y, recipe: "gear" });
    rig.run(200);
    expect(rig.armAt(X0 + 1, Y)).toEqual({ p: 2, t: 0, i: "iron-ore" });
    expect(must(rig.machineAt(X0 + 2, Y))).toMatchObject({ in: [0], out: 0 });
    expect(ore(rig, undefined)).toBe(10);
  });

  it("the source removed mid-swing: the arm still delivers what it holds", () => {
    const { rig, m } = swinging();
    rig.act(0, { type: "remove", x: X0, y: Y });
    rig.run(20);
    expect(m.in).toEqual([1]);
    expect(rig.armAt(X0 + 1, Y)?.i).toBeUndefined();
    // 9 ore went with the chest into the player's inventory
    expect(countItem(invOf(rig.world, "p0"), "iron-ore")).toBe(9);
  });
});

describe("outputValid", () => {
  it("an arm in front of a machine has a valid output", () => {
    const { rig } = line("smelter", "iron-plate");
    expect(outputValid(rig.world, must(buildingAt(rig.world, X0 + 1, Y)))).toBe(true);
  });

  it("an arm in front of bare ground does not", () => {
    const rig = createRig(1);
    const arm = rig.put("arm", X0, Y, 0);
    expect(outputValid(rig.world, arm)).toBe(false);
  });

  it("a mine facing a machine does not (d210): a mine gives it nothing", () => {
    const rig = createRig(1);
    const mine = rig.put("mine", X0, Y, 0); // its output tile is (X0 + 2, Y)
    rig.put("smelter", X0 + 2, Y, 0);
    expect(outputValid(rig.world, mine)).toBe(false);
  });
});
