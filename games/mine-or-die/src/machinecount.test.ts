/**
 * Items are neither lost nor made (spec 3A, "Tests", "Item count"): a seeded random run of hand
 * actions, hand crafts and ticks around a chain of chests, arms, a smelter and a crafter. Every item
 * has a worth in raw units (the table of `craft.test.ts`, extended); everything that exists adds up
 * to one number that only crafts, fuel and sales may change:
 *
 *  - a craft in a crafter or by hand turns its inputs into the same worth;
 *  - a smelter's craft is worth 1 more than its inputs (the coal that was paid with the fuel),
 *    and a coal taken into the fire is worth 1 less;
 *  - a sale takes an item to the pit: `market.sold` counts it, so it is added back.
 * Hand actions that succeed or are refused change nothing.
 */
import { createRandom, GameError } from "@games/game";
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { ITEM_IDS, type ItemId } from "./items";
import { KINDS } from "./kinds";
import { heldUnits, runningStacks } from "./machine";
import { RECIPE_IDS, recipeOf } from "./recipes";
import { saves } from "./saves";
import { createRig, type Rig } from "./testing";
import type { Action, Building, BuildingKind, Rot } from "./types";
import { invOf } from "./worldstate";

const WORTH: Record<ItemId, number> = {
  "iron-ore": 1,
  "copper-ore": 1,
  coal: 1,
  stone: 1,
  wood: 2,
  sapling: 1,
  plank: 1,
  "iron-plate": 2,
  "copper-plate": 2,
  brick: 3,
  gear: 2,
  wire: 1,
  crate: 3,
  motor: 4,
  "machine-kit": 10,
  belt: 3,
  mine: 15,
  chest: 4,
  splitter: 16,
  arm: 8,
  smelter: 30,
  "crafter-1": 45,
  "crafter-2": 95,
  "crafter-3": 115,
  axe: 4,
  pickaxe: 6,
};

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;

/** Everything that exists, in raw units. */
function worth(rig: Rig): number {
  let total = 0;
  const add = (item: ItemId, n: number) => {
    total += WORTH[item] * n;
  };
  for (const inv of Object.values(rig.world.inv)) for (const s of inv) if (s) add(s.item, s.n);
  for (const delta of Object.values(rig.world.chunks)) {
    for (const [index, b] of Object.entries(delta.b ?? {})) {
      add(b.kind, 1);
      const m = delta.machine?.[index];
      if (m) {
        for (const u of heldUnits(b, m)) add(u.item, u.n);
        for (const s of runningStacks(m)) add(s.item, s.n);
      }
    }
    for (const slots of Object.values(delta.chest ?? {}))
      for (const s of slots) if (s) add(s.item, s.n);
    for (const a of Object.values(delta.arm ?? {})) if (a.i) add(a.i, 1);
    for (const t of [...Object.values(delta.belt ?? {}), ...Object.values(delta.split ?? {})]) {
      for (const [item] of t.q) add(item, 1);
    }
    for (const mine of Object.values(delta.mine ?? {})) if (mine.held) add(mine.held, 1);
  }
  for (const p of Object.values(rig.head.players)) {
    // An upgrade is what its craft made (d344).
    if (p.axe) add("axe", 1);
    if (p.pickaxe) add("pickaxe", 1);
    for (const g of p.craft) {
      for (const [i, input] of (recipeOf(g.recipe)?.inputs ?? []).entries()) {
        add(input.item, g.held[i] ?? 0);
      }
    }
  }
  for (const [item, n] of Object.entries(rig.world.market.sold)) add(item as ItemId, n);
  return total;
}

/** The machines as a step sees them: whether a craft runs and whether a coal burns. */
function machines(rig: Rig): Map<string, { smelter: boolean; w: boolean; burning: boolean }> {
  const out = new Map<string, { smelter: boolean; w: boolean; burning: boolean }>();
  for (const [key, delta] of Object.entries(rig.world.chunks)) {
    for (const [index, m] of Object.entries(delta.machine ?? {})) {
      const b = delta.b?.[index] as Building;
      out.set(`${key}:${index}`, {
        smelter: KINDS[b.kind].works?.fuel === true,
        w: m.w === 1,
        burning: (m.b ?? 0) > 0,
      });
    }
  }
  return out;
}

describe("a seeded random run never loses or makes an item", () => {
  it("2 players, a chain of arms and machines, 3000 steps of hand actions and ticks", () => {
    const rig = createRig(2, { seed: 20261222, config: { dayMinutes: 60 } });
    const dice = createRandom(20261222);
    // The chain: ore chest -> arm -> smelter -> arm -> crafter -> arm -> chest
    const chestA = rig.put("chest", X0, Y, 0);
    rig.put("arm", X0 + 1, Y, 0);
    rig.put("smelter", X0 + 2, Y, 0);
    rig.put("arm", X0 + 4, Y, 0);
    rig.put("crafter-2", X0 + 5, Y, 0);
    rig.put("arm", X0 + 8, Y, 0);
    rig.put("chest", X0 + 9, Y, 0);
    expect(chestA.kind).toBe("chest");
    const stocked = rig.chestAt(X0, Y) ?? [];
    stocked[0] = { item: "iron-ore", n: 20 };
    stocked[1] = { item: "coal", n: 20 };
    stocked[2] = { item: "stone", n: 20 };
    Object.assign(rig.machineAt(X0 + 2, Y) ?? {}, { r: "iron-plate", in: [0] });
    Object.assign(rig.machineAt(X0 + 5, Y) ?? {}, { r: "gear", in: [0] });
    for (let seat = 0; seat < 2; seat++) {
      rig.place(seat, X0 + 4.5 + seat, Y + 4.5);
      for (const [item, n] of [
        ["wood", 20],
        ["iron-ore", 20],
        ["copper-ore", 10],
        ["coal", 20],
        ["stone", 20],
        ["iron-plate", 10],
        ["gear", 10],
        ["plank", 10],
        ["wire", 10],
        ["brick", 12],
        ["chest", 3],
        ["arm", 3],
        ["smelter", 1],
        ["crafter-1", 1],
      ] as const) {
        rig.give(seat, item, n);
      }
    }

    const done = { smelts: 0, burns: 0, ok: {} as Record<string, number>, refused: 0 };
    const tile = () => ({ x: X0 - 1 + dice.int(11), y: Y - 1 + dice.int(6) });
    // three times in four a tile of the smelter or the crafter, else any tile of the area
    const spot = () =>
      dice.int(4) > 0
        ? dice.pick([
            { x: X0 + 2, y: Y },
            { x: X0 + 6, y: Y + 1 },
          ])
        : tile();
    const itemOf = (seat: number, from: number): ItemId =>
      (invOf(rig.world, rig.ids[seat] as string)[from]?.item ?? dice.pick(ITEM_IDS)) as ItemId;

    function action(seat: number): Action {
      const at = spot();
      switch (dice.int(10)) {
        case 0:
        case 9: {
          // mostly a plausible put: something that is in the bag, on a machine, in a slot that
          // could take it; now and then anything at all
          const held = invOf(rig.world, rig.ids[seat] as string).flatMap((s, i) => (s ? [i] : []));
          const from = held.length > 0 && dice.int(10) > 0 ? dice.pick(held) : dice.int(15);
          const item = itemOf(seat, from);
          const machine = dice.pick([
            { x: X0 + 2, y: Y },
            { x: X0 + 6, y: Y + 1 },
          ]);
          const on = dice.int(4) > 0 ? machine : at;
          return {
            type: "machinePut",
            ...on,
            from,
            item,
            slot: item === "coal" ? 3 : dice.int(5),
          };
        }
        case 1:
          return { type: "machineTake", ...at, slot: dice.int(5) };
        case 2:
          return { type: "machineRecipe", ...at, recipe: dice.pick(RECIPE_IDS) };
        case 3:
          return { type: "remove", ...at };
        case 4: {
          const slot = dice.int(15);
          const item = itemOf(seat, slot);
          return {
            type: "place",
            slot,
            item: item as BuildingKind,
            ...at,
            rot: dice.int(4) as Rot,
          };
        }
        case 5:
          return { type: "grab", ...at };
        case 6:
          return { type: "craft", recipe: dice.pick(RECIPE_IDS), n: 1 + dice.int(3) };
        case 7:
          return { type: "cancelCraft" };
        case 8:
          return { type: "move", from: dice.int(15), to: dice.int(15) };
        default:
          return { type: "machineTake", ...at, slot: dice.int(5) };
      }
    }

    let before = worth(rig);
    function stepChecked(): void {
      const was = machines(rig);
      rig.step();
      const now = machines(rig);
      let smelts = 0;
      let burns = 0;
      for (const [key, m] of was) {
        const after = now.get(key);
        if (!after?.smelter) continue;
        if (m.w && !after.w) smelts += 1; // a craft finished: worth 1 more than its inputs
        if (!m.burning && after.burning) burns += 1; // a coal went into the fire
      }
      done.smelts += smelts;
      done.burns += burns;
      expect(worth(rig)).toBe(before + smelts - burns);
      before = worth(rig);
    }
    // 1000 quiet ticks first: 10 smelts of 96 ticks, and the gears after them, before the dice meddle
    for (let i = 0; i < 1000; i++) stepChecked();
    for (let i = 0; i < 3000; i++) {
      if (dice.int(100) < 45) {
        for (let n = 1 + dice.int(24); n > 0; n--) stepChecked();
      } else {
        const seat = dice.int(2);
        const a = action(seat);
        try {
          rig.act(seat, a);
          done.ok[a.type] = (done.ok[a.type] ?? 0) + 1;
        } catch (e) {
          if (!(e instanceof GameError)) throw e;
          done.refused += 1;
        }
        expect(worth(rig), JSON.stringify(a)).toBe(before);
      }
      if (i % 150 === 0) {
        // what the world holds is always a world the save code accepts
        const saved = saves.toSave(rig.head, rig.world);
        expect(() => saves.fromSave(saved, { gameVersion: 17, generatorVersion: 3 })).not.toThrow();
      }
    }
    // the run did something: smelts, burnt coal, and every kind of action went through
    expect(done.smelts).toBeGreaterThan(5);
    expect(done.burns).toBeGreaterThan(0);
    for (const type of [
      "machinePut",
      "machineTake",
      "machineRecipe",
      "remove",
      "place",
      "grab",
      "craft",
    ]) {
      expect(done.ok[type] ?? 0, `${type} never succeeded`).toBeGreaterThan(0);
    }
  });
});
