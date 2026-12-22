/**
 * Smelters and crafters (spec 3A, "Recipes" and "Rules"): every recipe in every machine that makes
 * it with the exact ticks, what a slot accepts, the fuel, a full output, and the status words. The
 * numbers are worked by hand in the comments: a craft takes `ceil(seconds / speed x 30)` ticks.
 */
import { GameError } from "@games/game";
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId } from "./items";
import { KINDS } from "./kinds";
import { accepts, emptyMachine, machineStatus } from "./machine";
import { M } from "./messages";
import { type RecipeId, recipesFor } from "./recipes";
import { createRig, type Rig } from "./testing";
import { SMELTER_COAL_TICKS } from "./tuning";
import type { BuildingKind, MachineState } from "./types";
import { invOf } from "./worldstate";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** A rig with one machine at (X0, Y) and the player next to it. */
function withMachine(kind: BuildingKind, recipe?: RecipeId): Rig {
  const rig = createRig(1);
  rig.put(kind, X0, Y, 0);
  rig.place(0, X0 + 1.5, Y + 4.5);
  if (recipe) rig.act(0, { type: "machineRecipe", x: X0, y: Y, recipe });
  return rig;
}

const slotOfItem = (rig: Rig, item: ItemId): number =>
  invOf(rig.world, "p0").findIndex((s) => s?.item === item);

/** Gives the player `n` of an item and puts all of it into a machine slot. */
function putIn(rig: Rig, slot: number, item: ItemId, n: number): void {
  rig.give(0, item, n);
  rig.act(0, { type: "machinePut", x: X0, y: Y, from: slotOfItem(rig, item), item, slot });
}

const m = (rig: Rig): MachineState => must(rig.machineAt(X0, Y));

type Case = [
  kind: BuildingKind,
  recipe: RecipeId,
  inputs: [ItemId, number][],
  out: ItemId,
  outN: number,
  ticks: number,
];

// ticks = ceil(seconds / speed x 30): smelter speed 1, crafters 0.5, 0.75 and 1.25.
const CASES: Case[] = [
  // 3.2 s / 1 x 30 = 96
  ["smelter", "iron-plate", [["iron-ore", 1]], "iron-plate", 1, 96],
  ["smelter", "copper-plate", [["copper-ore", 1]], "copper-plate", 1, 96],
  ["smelter", "brick", [["stone", 2]], "brick", 1, 96],
  // 0.5 s / 0.5 x 30 = 30
  ["crafter-1", "plank", [["wood", 1]], "plank", 2, 30],
  ["crafter-1", "gear", [["iron-plate", 1]], "gear", 1, 30],
  ["crafter-1", "wire", [["copper-plate", 1]], "wire", 2, 30],
  // 0.5 s / 0.75 x 30 = 20; 2 s / 0.75 x 30 = 80
  ["crafter-2", "plank", [["wood", 1]], "plank", 2, 20],
  ["crafter-2", "gear", [["iron-plate", 1]], "gear", 1, 20],
  ["crafter-2", "wire", [["copper-plate", 1]], "wire", 2, 20],
  [
    "crafter-2",
    "crate",
    [
      ["plank", 1],
      ["iron-plate", 1],
    ],
    "crate",
    1,
    20,
  ],
  [
    "crafter-2",
    "motor",
    [
      ["gear", 1],
      ["wire", 2],
    ],
    "motor",
    1,
    80,
  ],
  // 0.5 s / 1.25 x 30 = 12; 2 s / 1.25 x 30 = 48; 10 s / 1.25 x 30 = 240
  ["crafter-3", "plank", [["wood", 1]], "plank", 2, 12],
  ["crafter-3", "gear", [["iron-plate", 1]], "gear", 1, 12],
  ["crafter-3", "wire", [["copper-plate", 1]], "wire", 2, 12],
  [
    "crafter-3",
    "crate",
    [
      ["plank", 1],
      ["iron-plate", 1],
    ],
    "crate",
    1,
    12,
  ],
  [
    "crafter-3",
    "motor",
    [
      ["gear", 1],
      ["wire", 2],
    ],
    "motor",
    1,
    48,
  ],
  [
    "crafter-3",
    "machine-kit",
    [
      ["crate", 1],
      ["motor", 1],
      ["brick", 1],
    ],
    "machine-kit",
    1,
    240,
  ],
];

describe("every recipe in every machine that makes it", () => {
  it.each(CASES)("%s makes %s in %i ticks, then the next on the tick after", (kind, recipe, inputs, out, outN, ticks) => {
    const rig = withMachine(kind, recipe);
    // Three crafts' worth in the slots (and a coal for a smelter: one lasts 1332 ticks, 3 x 96 = 288).
    inputs.forEach(([item, n], slot) => putIn(rig, slot, item, 3 * n));
    if (KINDS[kind].works?.fuel) putIn(rig, 3, "coal", 1);
    rig.run(ticks - 1);
    expect(m(rig).out).toBe(0);
    expect(m(rig).w).toBe(1);
    rig.run(1);
    expect(m(rig).out).toBe(outN);
    expect(m(rig).w).toBeUndefined();
    expect(m(rig).t).toBe(0);
    // The second craft starts on the next tick: it is done `ticks` later, not before.
    rig.run(ticks - 1);
    expect(m(rig).out).toBe(outN);
    rig.run(1);
    expect(m(rig).out).toBe(2 * outN);
    rig.run(ticks);
    expect(m(rig).out).toBe(3 * outN);
    expect(m(rig).in).toEqual(inputs.map(() => 0));
    expect(machineStatus({ kind }, m(rig))).toBe("idle");
    expect(out).toBe(must(recipesFor(kind).find((r) => r.id === recipe)).output.item);
  });
});

describe("which machine lists which recipe", () => {
  it("a machine lists the recipes it makes whose inputs fit its slots", () => {
    const ids = (kind: BuildingKind) => recipesFor(kind).map((r) => r.id);
    expect(ids("smelter")).toEqual(["iron-plate", "copper-plate", "brick"]);
    expect(ids("crafter-1")).toEqual(["plank", "gear", "wire"]);
    expect(ids("crafter-2")).toEqual(["plank", "gear", "wire", "crate", "motor"]);
    expect(ids("crafter-3")).toEqual(["plank", "gear", "wire", "crate", "motor", "machine-kit"]);
    expect(ids("belt")).toEqual([]);
  });

  it("a recipe with too many inputs, or from the other maker, is refused", () => {
    const refused = (kind: BuildingKind, recipe: string) => {
      const rig = withMachine(kind);
      expect(() => rig.act(0, { type: "machineRecipe", x: X0, y: Y, recipe })).toThrow(
        new GameError(M.cannotMakeThat),
      );
      expect(m(rig)).toEqual(emptyMachine());
    };
    refused("crafter-1", "crate"); // two inputs
    refused("crafter-1", "motor");
    refused("crafter-2", "machine-kit"); // three inputs
    refused("smelter", "plank"); // a crafter's recipe
    refused("crafter-3", "iron-plate"); // a smelter's recipe
    refused("crafter-3", "belt"); // a building: by hand only
    refused("crafter-3", "toString");
  });
});

describe("accepts: the room a slot has for an item", () => {
  const smelter = { kind: "smelter" } as const;
  const kit = { kind: "crafter-3" } as const;

  it("an input takes the chosen recipe's input at that index, up to a stack of 20", () => {
    const rig = withMachine("smelter", "iron-plate");
    expect(accepts(smelter, m(rig), 0, "iron-ore")).toBe(20);
    m(rig).in[0] = 15;
    expect(accepts(smelter, m(rig), 0, "iron-ore")).toBe(5);
    m(rig).in[0] = 20;
    expect(accepts(smelter, m(rig), 0, "iron-ore")).toBe(0);
    expect(accepts(smelter, m(rig), 0, "copper-ore")).toBe(0);
    expect(accepts(smelter, m(rig), 0, "coal")).toBe(0); // coal is fuel, not an input
    expect(accepts(smelter, m(rig), 1, "iron-ore")).toBe(0); // a smelter has one input
  });

  it("each input of a recipe has its own item", () => {
    const rig = withMachine("crafter-3", "machine-kit");
    expect(accepts(kit, m(rig), 0, "crate")).toBe(20);
    expect(accepts(kit, m(rig), 1, "motor")).toBe(20);
    expect(accepts(kit, m(rig), 2, "brick")).toBe(20);
    expect(accepts(kit, m(rig), 0, "motor")).toBe(0);
    expect(accepts(kit, m(rig), 2, "crate")).toBe(0);
  });

  it("the fuel slot takes coal, also with no recipe chosen, and only a smelter has one", () => {
    const rig = withMachine("smelter");
    expect(accepts(smelter, m(rig), 3, "coal")).toBe(20);
    expect(accepts(smelter, m(rig), 3, "iron-ore")).toBe(0);
    expect(accepts(smelter, m(rig), 0, "iron-ore")).toBe(0); // no recipe: no input takes anything
    m(rig).f = 12;
    expect(accepts(smelter, m(rig), 3, "coal")).toBe(8);
    const crafter = withMachine("crafter-1", "gear");
    expect(accepts({ kind: "crafter-1" }, m(crafter), 3, "coal")).toBe(0);
  });

  it("the output slot takes nothing", () => {
    const rig = withMachine("smelter", "iron-plate");
    expect(accepts(smelter, m(rig), 4, "iron-plate")).toBe(0);
    expect(accepts(smelter, m(rig), 4, "coal")).toBe(0);
  });
});

describe("a full output", () => {
  it("stops a craft from starting when out + the recipe's output would pass 20", () => {
    // plank makes 2: 19 + 2 = 21 does not fit
    const rig = withMachine("crafter-1", "plank");
    putIn(rig, 0, "wood", 5);
    m(rig).out = 19;
    rig.run(100);
    expect(m(rig).in[0]).toBe(5);
    expect(m(rig).w).toBeUndefined();
    expect(machineStatus({ kind: "crafter-1" }, m(rig))).toBe("full");
    // 18 + 2 = 20 fits exactly: the craft starts, and 30 ticks later the slot is full
    m(rig).out = 18;
    rig.run(1);
    expect(m(rig).w).toBe(1);
    expect(m(rig).in[0]).toBe(4);
    rig.run(29);
    expect(m(rig).out).toBe(20);
  });

  it("goes on once the output has room again", () => {
    const rig = withMachine("crafter-1", "gear");
    putIn(rig, 0, "iron-plate", 3);
    m(rig).out = 20;
    rig.run(60);
    expect(m(rig).in[0]).toBe(3);
    rig.act(0, { type: "machineTake", x: X0, y: Y, slot: 4 });
    expect(m(rig).out).toBe(0);
    rig.run(30);
    expect(m(rig).out).toBe(1);
    expect(m(rig).in[0]).toBe(2);
  });
});

describe("the smelter's fuel", () => {
  it("a coal burns 1332 ticks: 44.4 s at 30 ticks a second, about 13.9 plates", () => {
    expect(SMELTER_COAL_TICKS).toBe(1332);
    const rig = withMachine("smelter", "iron-plate");
    putIn(rig, 0, "iron-ore", 20);
    putIn(rig, 3, "coal", 2);
    rig.run(1);
    // the first craft started and took a coal: 2 -> 1 in the slot, 1332 ticks to burn, one gone
    expect(m(rig)).toMatchObject({ w: 1, t: 1, f: 1, b: 1331 });
    rig.run(1331);
    // 1332 ticks in: 13 crafts done (13 x 96 = 1248), the 14th started at tick 1249 and is 84 in
    expect(m(rig).out).toBe(13);
    expect(m(rig)).toMatchObject({ w: 1, t: 84, f: 1 });
    expect(m(rig).b).toBeUndefined();
    expect(m(rig).in[0]).toBe(6); // 20 - 14
    rig.run(1);
    // the burning coal is spent: the second is taken on the next tick
    expect(m(rig)).toMatchObject({ t: 85, b: 1331 });
    expect(m(rig).f).toBeUndefined();
  });

  it("coal burns only while a craft runs: an idle smelter keeps its coal", () => {
    const rig = withMachine("smelter", "iron-plate");
    putIn(rig, 3, "coal", 3);
    rig.run(500);
    expect(m(rig)).toMatchObject({ f: 3, t: 0 });
    expect(m(rig).b).toBeUndefined();
    expect(m(rig).w).toBeUndefined();
  });

  it("inputs without any coal never start a craft", () => {
    const rig = withMachine("smelter", "iron-plate");
    putIn(rig, 0, "iron-ore", 5);
    rig.run(100);
    expect(m(rig)).toMatchObject({ in: [5], out: 0, t: 0 });
    expect(m(rig).w).toBeUndefined();
    expect(machineStatus({ kind: "smelter" }, m(rig))).toBe("nofuel");
  });

  it("stops without coal in the middle of a craft and goes on when coal is put in", () => {
    const rig = withMachine("smelter", "iron-plate");
    putIn(rig, 0, "iron-ore", 20);
    putIn(rig, 3, "coal", 1);
    rig.run(1332);
    // the same 1332 ticks as above, but there is no second coal: the 14th craft is 84 in
    expect(m(rig)).toMatchObject({ out: 13, w: 1, t: 84 });
    expect(m(rig).f).toBeUndefined();
    expect(m(rig).b).toBeUndefined();
    expect(machineStatus({ kind: "smelter" }, m(rig))).toBe("nofuel");
    rig.run(50);
    expect(m(rig)).toMatchObject({ out: 13, w: 1, t: 84 });
    putIn(rig, 3, "coal", 1);
    rig.run(11);
    expect(m(rig)).toMatchObject({ out: 13, t: 95 }); // 84 + 11
    rig.run(1);
    expect(m(rig).out).toBe(14);
    expect(m(rig).w).toBeUndefined();
  });

  it("brick burns the same fuel: 2 stone and a coal make a brick in 96 ticks", () => {
    const rig = withMachine("smelter", "brick");
    putIn(rig, 0, "stone", 4);
    putIn(rig, 3, "coal", 1);
    rig.run(96);
    expect(m(rig)).toMatchObject({ out: 1, in: [2] });
    rig.run(96);
    expect(m(rig)).toMatchObject({ out: 2, in: [0] });
    expect(m(rig).f).toBeUndefined();
    expect(m(rig).b).toBe(SMELTER_COAL_TICKS - 192);
  });
});

describe("status", () => {
  const smelter = { kind: "smelter" } as const;

  it("norecipe, idle, working, nofuel and full", () => {
    const rig = withMachine("smelter");
    expect(machineStatus(smelter, m(rig))).toBe("norecipe");
    rig.act(0, { type: "machineRecipe", x: X0, y: Y, recipe: "iron-plate" });
    expect(machineStatus(smelter, m(rig))).toBe("idle");
    putIn(rig, 0, "iron-ore", 2);
    expect(machineStatus(smelter, m(rig))).toBe("nofuel");
    putIn(rig, 3, "coal", 1);
    expect(machineStatus(smelter, m(rig))).toBe("working");
    rig.run(1);
    expect(machineStatus(smelter, m(rig))).toBe("working");
    m(rig).out = 20;
    rig.run(96);
    // the second craft cannot start: the output is full
    expect(machineStatus(smelter, m(rig))).toBe("full");
  });

  it("missing input is the status even when fuel is missing too", () => {
    const rig = withMachine("smelter", "iron-plate");
    expect(machineStatus(smelter, m(rig))).toBe("idle");
    putIn(rig, 0, "iron-ore", 1);
    expect(machineStatus(smelter, m(rig))).toBe("nofuel");
  });

  it("a crafter has no fuel: with its inputs it works", () => {
    const rig = withMachine("crafter-2", "crate");
    putIn(rig, 0, "plank", 1);
    expect(machineStatus({ kind: "crafter-2" }, m(rig))).toBe("idle"); // the iron plate is missing
    putIn(rig, 1, "iron-plate", 1);
    expect(machineStatus({ kind: "crafter-2" }, m(rig))).toBe("working");
  });
});

describe("the machine record", () => {
  it("a placed machine starts empty and is in the world's record", () => {
    const rig = withMachine("crafter-2");
    expect(m(rig)).toEqual({ in: [], out: 0, t: 0 });
    expect(countItem(invOf(rig.world, "p0"), "crafter-2")).toBe(0);
  });
});
