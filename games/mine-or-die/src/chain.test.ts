/**
 * The full chain (spec 3A, "Tests"): ore to machine kit to the pit by belts, arms and machines, for
 * one simulated day. The chests hold what 2 kits take and nothing else reaches the pit, so the
 * money is worked by hand: 2 kits x 12,000 = 24,000.
 *
 * What 2 kits take (recipes.md): 2 crates (2 planks = 1 wood, and 2 iron plates), 2 motors (2 gears
 * = 2 iron plates, and 4 wire = 2 copper plates) and 2 bricks (4 stone). The smelters burn coal:
 * a coal lasts 1332 ticks and no smelter works longer than 2 x 96 = 192.
 */
import { describe, expect, it } from "vitest";
import type { ItemId } from "./items";
import type { RecipeId } from "./recipes";
import { createRig, type Rig } from "./testing";
import type { BuildingKind, Rot } from "./types";

const stack = (item: ItemId, n: number) => ({ item, n });

/** Builds the chain; the player stands next to each machine to pick its recipe. */
function chain(): Rig {
  const rig = createRig(1, { seed: 2024, config: { dayMinutes: 10 } });
  const at = (kind: BuildingKind, x: number, y: number, rot: Rot = 0) => rig.put(kind, x, y, rot);
  const machine = (kind: BuildingKind, x: number, y: number, recipe: RecipeId) => {
    at(kind, x, y);
    rig.place(0, x + 0.5, y - 1.5);
    rig.act(0, { type: "machineRecipe", x, y, recipe });
  };
  const stock = (x: number, y: number, ...items: [ItemId, number][]) => {
    at("chest", x, y);
    const slots = rig.chestAt(x, y) ?? [];
    items.forEach(([item, n], i) => {
      slots[i] = stack(item, n);
    });
  };

  // Iron for the gears: ore and coal -> a smelter -> a gear crafter (east)
  stock(80, 80, ["iron-ore", 2], ["coal", 1]);
  at("arm", 80, 81, 1);
  machine("smelter", 80, 82, "iron-plate");
  at("arm", 82, 82);
  machine("crafter-1", 83, 82, "gear");
  // Iron for the crates, from a smelter of its own: two arms on one smelter would let the first
  // in tile order take every plate
  stock(76, 82, ["iron-ore", 2], ["coal", 1]);
  at("arm", 77, 82);
  machine("smelter", 78, 82, "iron-plate");
  at("arm", 79, 84, 1);
  // Planks: wood -> planks -> the crate crafter
  stock(72, 86, ["wood", 1]);
  at("arm", 73, 86);
  machine("crafter-1", 74, 85, "plank");
  at("arm", 77, 86);
  machine("crafter-2", 78, 85, "crate");
  // Copper: ore and coal -> a smelter -> wire
  stock(78, 74, ["copper-ore", 2], ["coal", 1]);
  at("arm", 79, 74);
  machine("smelter", 80, 74, "copper-plate");
  at("arm", 82, 74);
  machine("crafter-1", 83, 74, "wire");
  // Motors from gears (north) and wire (south)
  machine("crafter-2", 83, 78, "motor");
  at("arm", 84, 77, 1);
  at("arm", 84, 81, 3);
  // Bricks: stone and coal -> a smelter
  stock(94, 85, ["stone", 4], ["coal", 1]);
  at("arm", 93, 85, 2);
  machine("smelter", 91, 85, "brick");
  // The kit crafter, fed crates by one belt, motors by another, bricks by an arm
  machine("crafter-3", 87, 84, "machine-kit");
  at("arm", 81, 86); // crates out of the crate crafter onto the belt
  for (let x = 82; x <= 85; x++) at("belt", x, 86);
  at("arm", 86, 86);
  at("arm", 86, 79); // motors out onto the other belt
  for (let y = 79; y <= 82; y++) at("belt", 87, y, 1);
  at("arm", 87, 83, 1);
  at("arm", 90, 85, 2);
  // The kits leave by a belt that runs west along y = 88 and north along x = 64 into the pit
  at("arm", 88, 87, 1);
  for (let x = 88; x >= 65; x--) at("belt", x, 88, 2);
  for (let y = 88; y >= 66; y--) at("belt", 64, y, 3);
  return rig;
}

describe("the full chain for one day", () => {
  // A whole day of 18,000 ticks: about 2 s of work, more on a busy machine.
  it("2 kits from raw ore, stone and wood earn exactly 24,000 in the pit", { timeout: 30_000 }, () => {
    const rig = chain();
    expect(rig.head.quota).toBe(10_000);
    rig.run(18_000 - 1); // a 10 minute day is 18,000 ticks
    expect(rig.head.phase).toBe("day");
    rig.run(1);
    expect(rig.head.phase).toBe("shift"); // 24,000 meets the quota of 10,000
    expect(rig.head.earned).toBe(24_000);
    expect(rig.head.money).toBe(24_000);
    expect(rig.world.market.sold).toEqual({ "machine-kit": 2 });
  });

  it("the kits are made well inside the day, and nothing but kits reaches the pit", () => {
    const rig = chain();
    rig.run(3000);
    expect(rig.head.earned).toBe(24_000);
    // the kit crafter has nothing left over, and the bricks, crates and motors went into it
    expect(rig.machineAt(87, 84)).toMatchObject({ out: 0, in: [0, 0, 0] });
    expect(rig.machineAt(78, 85)?.out).toBe(0); // both crates went
    expect(rig.machineAt(83, 78)?.out).toBe(0); // both motors went
    expect(rig.machineAt(91, 85)?.out).toBe(0); // both bricks went
  });
});
