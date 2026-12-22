/**
 * Smelters and crafters by hand (spec 3A, "By hand"): put, take, change the recipe, remove and
 * grab, with their refusals, reach, the stats and the parsing of the new actions. Numbers are worked
 * by hand in the comments.
 */
import { GameError } from "@games/game";
import { describe, expect, it } from "vitest";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId } from "./items";
import { M } from "./messages";
import { parseAction } from "./parse";
import { createRig, type Rig } from "./testing";
import type { Action, BuildingKind, MachineState } from "./types";
import { buildingAt } from "./world";
import { invOf } from "./worldstate";

const C = pitCentre(128);
const X0 = C + 4;
const Y = C + 5;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

function setup(kind: BuildingKind, players = 1): Rig {
  const rig = createRig(players);
  rig.put(kind, X0, Y, 0);
  for (let i = 0; i < players; i++) rig.place(i, X0 + 1.5 + i, Y + 4.5);
  return rig;
}

const m = (rig: Rig): MachineState => must(rig.machineAt(X0, Y));
const inv = (rig: Rig, seat = 0) => invOf(rig.world, rig.ids[seat] as string);
const have = (rig: Rig, item: ItemId, seat = 0): number => countItem(inv(rig, seat), item);
const acts = (rig: Rig): number => must(rig.world.samples.cur.p0).act;

const recipe = (rig: Rig, id: string, seat = 0) =>
  rig.act(seat, { type: "machineRecipe", x: X0, y: Y, recipe: id });
const put = (rig: Rig, slot: number, item: ItemId, seat = 0) =>
  rig.act(seat, {
    type: "machinePut",
    x: X0,
    y: Y,
    from: inv(rig, seat).findIndex((s) => s?.item === item),
    item,
    slot,
  });
const take = (rig: Rig, slot: number, seat = 0) =>
  rig.act(seat, { type: "machineTake", x: X0, y: Y, slot });

/** Fills every slot of the player's inventory with a full stack of wood. */
const fillWithWood = (rig: Rig): void => rig.give(0, "wood", 15 * 20);

describe("machinePut", () => {
  it("moves what fits: 15 ore into a slot that holds 10 puts 10 in and leaves 5", () => {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    m(rig).in[0] = 10;
    rig.give(0, "iron-ore", 15);
    put(rig, 0, "iron-ore");
    expect(m(rig).in[0]).toBe(20);
    expect(have(rig, "iron-ore")).toBe(5);
  });

  it("moves the whole stack when it fits, into the fuel slot of a smelter with no recipe yet", () => {
    const rig = setup("smelter");
    rig.give(0, "coal", 4);
    put(rig, 3, "coal");
    expect(m(rig).f).toBe(4);
    expect(have(rig, "coal")).toBe(0);
  });

  it("works with any tile of the machine", () => {
    const rig = setup("crafter-1");
    recipe(rig, "gear");
    rig.give(0, "iron-plate", 3);
    rig.act(0, {
      type: "machinePut",
      x: X0 + 2,
      y: Y + 2,
      from: inv(rig).findIndex((s) => s?.item === "iron-plate"),
      item: "iron-plate",
      slot: 0,
    });
    expect(m(rig).in[0]).toBe(3);
  });

  it("refuses the wrong slot, and nothing moves", () => {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    rig.give(0, "iron-ore", 5);
    rig.give(0, "coal", 5);
    const before = structuredClone(m(rig));
    for (const [slot, item] of [
      [3, "iron-ore"], // ore is not fuel
      [0, "coal"], // coal is not an input
      [4, "iron-ore"], // the output takes nothing
      [1, "iron-ore"], // a smelter has one input
    ] as const) {
      expect(() => put(rig, slot, item)).toThrow(new GameError(M.machineRefuses));
    }
    expect(m(rig)).toEqual(before);
    expect(have(rig, "iron-ore")).toBe(5);
    expect(have(rig, "coal")).toBe(5);
  });

  it("refuses an input before a recipe is chosen", () => {
    const rig = setup("crafter-1");
    rig.give(0, "iron-plate", 2);
    expect(() => put(rig, 0, "iron-plate")).toThrow(new GameError(M.machineRefuses));
  });

  it("refuses a full slot", () => {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    m(rig).in[0] = 20;
    rig.give(0, "iron-ore", 1);
    expect(() => put(rig, 0, "iron-ore")).toThrow(new GameError(M.machineRefuses));
  });

  it("refuses an item that is not the one in the inventory slot, and an empty slot", () => {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    rig.give(0, "coal", 2);
    expect(() =>
      rig.act(0, { type: "machinePut", x: X0, y: Y, from: 0, item: "iron-ore", slot: 0 }),
    ).toThrow(new GameError(M.slotChanged));
    expect(() =>
      rig.act(0, { type: "machinePut", x: X0, y: Y, from: 9, item: "coal", slot: 3 }),
    ).toThrow(new GameError(M.nothingInSlot));
    expect(m(rig).f).toBeUndefined();
  });

  it("refuses a building that is not a machine, and bare ground", () => {
    const rig = setup("smelter");
    rig.put("chest", X0 + 5, Y, 0);
    rig.give(0, "coal", 1);
    // Both tiles are in reach of the player at (X0+1.5, Y+4.5): 4 and 3 tiles across, 4 down.
    for (const x of [X0 + 5, X0 + 4]) {
      expect(() =>
        rig.act(0, { type: "machinePut", x, y: Y, from: 0, item: "coal", slot: 3 }),
      ).toThrow(new GameError(M.notAMachine));
    }
  });

  it("is refused out of reach: 6 tiles from the nearest tile of the machine", () => {
    const rig = createRig(1);
    rig.put("crafter-1", X0, Y, 0); // tiles X0..X0+2: the nearest tile centre east is X0 + 2.5
    rig.give(0, "iron-plate", 2);
    const slot = inv(rig).findIndex((s) => s?.item === "iron-plate");
    const tryPut = () =>
      rig.act(0, {
        type: "machinePut",
        x: X0,
        y: Y,
        from: slot,
        item: "iron-plate",
        slot: 0,
      });
    rig.place(0, X0 + 2.5, Y + 1.5);
    recipe(rig, "gear");
    rig.place(0, X0 + 2.5 + 6.2, Y + 1.5);
    expect(tryPut).toThrow(new GameError(M.tooFar));
    expect(() => take(rig, 4)).toThrow(new GameError(M.tooFar));
    expect(() => recipe(rig, "plank")).toThrow(new GameError(M.tooFar));
    rig.place(0, X0 + 2.5 + 5.9, Y + 1.5);
    tryPut();
    expect(m(rig).in[0]).toBe(2);
  });

  it("out of reach says the same for a machine, a chest and bare ground; a machine in reach works from a far tile", () => {
    const rig = createRig(1);
    rig.put("crafter-1", X0, Y, 0); // tiles X0..X0+2 by Y..Y+2
    rig.put("chest", X0 + 5, Y, 0);
    rig.give(0, "iron-plate", 2);
    const from = inv(rig).findIndex((s) => s?.item === "iron-plate");
    const putAt = (x: number, y: number) =>
      rig.act(0, { type: "machinePut", x, y, from, item: "iron-plate", slot: 0 });
    rig.place(0, X0 + 1.5, Y + 3.5);
    recipe(rig, "gear");
    // 20 tiles away: the machine, the chest and the bare tile all say "too far", never "not a machine".
    rig.place(0, X0 + 21.5, Y + 3.5);
    for (const x of [X0, X0 + 5, X0 + 9]) {
      expect(() => putAt(x, Y)).toThrow(new GameError(M.tooFar));
    }
    // In reach, the bare tile and the chest are "not a machine".
    rig.place(0, X0 + 7.5, Y + 3.5);
    for (const x of [X0 + 5, X0 + 9]) {
      expect(() => putAt(x, Y)).toThrow(new GameError(M.notAMachine));
    }
    // The nearest centre of the machine is (X0+2.5, Y+2.5). Standing 5.8 from it, the origin tile
    // centre (X0+0.5, Y+0.5) is 7.8 away, and the machine is still in reach.
    rig.place(0, X0 + 2.5 + 5.8, Y + 2.5);
    putAt(X0, Y);
    expect(m(rig).in[0]).toBe(2);
  });

  it("is refused in the shift between days", () => {
    const rig = setup("smelter");
    rig.give(0, "coal", 1);
    rig.head.phase = "shift";
    expect(() => put(rig, 3, "coal")).toThrow(new GameError(M.dayOver));
    expect(() => take(rig, 3)).toThrow(new GameError(M.dayOver));
    expect(() => recipe(rig, "brick")).toThrow(new GameError(M.dayOver));
  });
});

describe("machineTake", () => {
  it("moves what fits: 8 gears with room for 5 take 5 and leave 3", () => {
    const rig = setup("crafter-1");
    recipe(rig, "gear");
    m(rig).out = 8;
    rig.give(0, "wood", 14 * 20); // 14 slots full of wood
    rig.give(0, "gear", 15); // the 15th slot has room for 5 more
    take(rig, 4);
    expect(have(rig, "gear")).toBe(20);
    expect(m(rig).out).toBe(3);
  });

  it("takes inputs and fuel back too", () => {
    const rig = setup("smelter");
    recipe(rig, "brick");
    m(rig).in[0] = 6;
    m(rig).f = 3;
    take(rig, 0);
    take(rig, 3);
    expect(have(rig, "stone")).toBe(6);
    expect(have(rig, "coal")).toBe(3);
    expect(m(rig).in[0]).toBe(0);
    expect(m(rig).f).toBeUndefined();
  });

  it("is refused when nothing fits, and when the slot is empty", () => {
    const rig = setup("crafter-1");
    recipe(rig, "gear");
    expect(() => take(rig, 4)).toThrow(new GameError(M.nothingToTake));
    m(rig).out = 8;
    fillWithWood(rig);
    expect(() => take(rig, 4)).toThrow(new GameError(M.inventoryFull));
    expect(m(rig).out).toBe(8);
  });

  it("of two takers the second finds the slot empty and is refused", () => {
    const rig = setup("crafter-1", 2);
    recipe(rig, "gear");
    m(rig).out = 1;
    take(rig, 4, 0);
    expect(() => take(rig, 4, 1)).toThrow(new GameError(M.nothingToTake));
    expect(have(rig, "gear", 0)).toBe(1);
    expect(have(rig, "gear", 1)).toBe(0);
  });
});

describe("machineRecipe", () => {
  /** A smelter in the middle of a craft: 3 ore waiting, 1 in the running craft, 2 plates, 4 coal, 700 burning. */
  function busy(): Rig {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    Object.assign(m(rig), { in: [3], out: 2, w: 1, t: 10, f: 4, b: 700 });
    return rig;
  }

  it("hands back the inputs, the output and the running craft's inputs, and keeps f and b", () => {
    const rig = busy();
    recipe(rig, "brick");
    expect(have(rig, "iron-ore")).toBe(4); // 3 waiting + 1 in the running craft
    expect(have(rig, "iron-plate")).toBe(2);
    expect(have(rig, "coal")).toBe(0); // the fuel stays in the machine
    expect(m(rig)).toEqual({ r: "brick", in: [0], out: 0, t: 0, f: 4, b: 700 });
  });

  it("sets up the slots of a recipe with three inputs", () => {
    const rig = setup("crafter-3");
    recipe(rig, "machine-kit");
    expect(m(rig)).toEqual({ r: "machine-kit", in: [0, 0, 0], out: 0, t: 0 });
  });

  it("all or nothing: with no room for what comes back, nothing changes", () => {
    const rig = busy();
    fillWithWood(rig);
    const before = structuredClone(m(rig));
    expect(() => recipe(rig, "brick")).toThrow(new GameError(M.makeRoom));
    expect(m(rig)).toEqual(before);
    expect(have(rig, "iron-ore")).toBe(0);
  });

  it("the recipe it already has changes nothing, even with no room", () => {
    const rig = busy();
    fillWithWood(rig);
    const before = structuredClone(m(rig));
    recipe(rig, "iron-plate");
    expect(m(rig)).toEqual(before);
  });

  it("refuses a recipe the machine cannot make", () => {
    const rig = busy();
    expect(() => recipe(rig, "gear")).toThrow(new GameError(M.cannotMakeThat));
    expect(m(rig).r).toBe("iron-plate");
  });
});

describe("remove and grab", () => {
  /** The same busy smelter: in 3, out 2, a craft running on 1 ore, 4 coal in the slot, 700 burning. */
  function busy(): Rig {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    Object.assign(m(rig), { in: [3], out: 2, w: 1, t: 10, f: 4, b: 700 });
    return rig;
  }

  it("grab hands over the slots and the fuel, and leaves the running craft alone", () => {
    const rig = busy();
    rig.act(0, { type: "grab", x: X0 + 1, y: Y + 1 });
    expect(have(rig, "iron-ore")).toBe(3); // not 4: the running craft's ore is not there twice
    expect(have(rig, "coal")).toBe(4);
    expect(have(rig, "iron-plate")).toBe(2);
    expect(m(rig)).toEqual({ r: "iron-plate", in: [0], out: 0, t: 10, w: 1, b: 700 });
    // the craft goes on and yields its plate once: 96 - 10 = 86 more ticks
    rig.run(85);
    expect(m(rig).out).toBe(0);
    rig.run(1);
    expect(m(rig).out).toBe(1);
    expect(have(rig, "iron-ore")).toBe(3);
  });

  it("grab with nothing in the slots is refused, even with a craft running", () => {
    const rig = setup("smelter");
    recipe(rig, "iron-plate");
    Object.assign(m(rig), { in: [0], w: 1, t: 5, b: 100 });
    expect(() => rig.act(0, { type: "grab", x: X0, y: Y })).toThrow(new GameError(M.nothingToGrab));
  });

  it("remove gives the machine, the slots, the fuel and the running craft's inputs once", () => {
    const rig = busy();
    rig.act(0, { type: "remove", x: X0 + 1, y: Y });
    expect(have(rig, "smelter")).toBe(1);
    expect(have(rig, "iron-ore")).toBe(4); // 3 + the 1 of the running craft
    expect(have(rig, "coal")).toBe(4);
    expect(have(rig, "iron-plate")).toBe(2);
    expect(rig.machineAt(X0, Y)).toBeUndefined();
    expect(buildingAt(rig.world, X0, Y)).toBeUndefined();
  });

  it("remove after a grab returns the running inputs, still only once", () => {
    const rig = busy();
    rig.act(0, { type: "grab", x: X0, y: Y });
    rig.act(0, { type: "remove", x: X0, y: Y });
    expect(have(rig, "iron-ore")).toBe(4); // 3 from the grab, 1 from the running craft
  });

  it("remove with no room for all of it changes nothing", () => {
    const rig = busy();
    fillWithWood(rig);
    expect(() => rig.act(0, { type: "remove", x: X0, y: Y })).toThrow(GameError);
    expect(m(rig)).toEqual({ r: "iron-plate", in: [3], out: 2, w: 1, t: 10, f: 4, b: 700 });
    expect(have(rig, "smelter")).toBe(0);
  });

  it("reach is to the nearest tile of the machine, whichever tile is sent", () => {
    const rig = setup("crafter-1"); // tiles X0..X0+2 by Y..Y+2; the nearest centre east is (X0+2.5, Y+2.5)
    recipe(rig, "gear");
    m(rig).out = 3;
    // 5.8 tiles east of the nearest centre: 5.8 <= 6. The origin's centre is 7.8 away.
    rig.place(0, X0 + 2.5 + 5.8, Y + 2.5);
    rig.act(0, { type: "grab", x: X0, y: Y });
    expect(have(rig, "gear")).toBe(3);
    // 6.2 tiles from the nearest centre: both are refused, with the same words for any tile.
    rig.place(0, X0 + 2.5 + 6.2, Y + 2.5);
    for (const [x, y] of [
      [X0, Y],
      [X0 + 2, Y + 2],
    ] as const) {
      expect(() => rig.act(0, { type: "grab", x, y })).toThrow(new GameError(M.tooFar));
      expect(() => rig.act(0, { type: "remove", x, y })).toThrow(new GameError(M.tooFar));
    }
    rig.place(0, X0 + 2.5 + 5.8, Y + 2.5);
    rig.act(0, { type: "remove", x: X0, y: Y });
    expect(have(rig, "crafter-1")).toBe(1);
    expect(rig.machineAt(X0, Y)).toBeUndefined();
  });

  it("an idle crafter removes with its items too", () => {
    const rig = setup("crafter-2");
    recipe(rig, "motor");
    Object.assign(m(rig), { in: [2, 5], out: 1 });
    rig.act(0, { type: "remove", x: X0 + 1, y: Y + 1 });
    expect(have(rig, "crafter-2")).toBe(1);
    expect(have(rig, "gear")).toBe(2);
    expect(have(rig, "wire")).toBe(5);
    expect(have(rig, "motor")).toBe(1);
  });
});

describe("stats", () => {
  it("put, take and the recipe are not actions; placing, removing and grabbing are", () => {
    const rig = setup("smelter");
    rig.give(0, "coal", 4);
    const start = acts(rig);
    recipe(rig, "iron-plate");
    put(rig, 3, "coal");
    take(rig, 3);
    expect(acts(rig)).toBe(start);
    put(rig, 3, "coal");
    rig.act(0, { type: "grab", x: X0, y: Y });
    expect(acts(rig)).toBe(start + 1);
    rig.act(0, { type: "remove", x: X0, y: Y });
    expect(acts(rig)).toBe(start + 2);
    rig.act(0, {
      type: "place",
      slot: inv(rig).findIndex((s) => s?.item === "smelter"),
      item: "smelter",
      x: X0,
      y: Y,
      rot: 0,
    });
    expect(acts(rig)).toBe(start + 3);
  });
});

describe("parseAction of the machine actions", () => {
  const ok = (a: unknown): Action => parseAction(a);

  it("takes well-formed ones", () => {
    expect(ok({ type: "machinePut", x: 5, y: 6, from: 2, item: "coal", slot: 3 })).toEqual({
      type: "machinePut",
      x: 5,
      y: 6,
      from: 2,
      item: "coal",
      slot: 3,
    });
    expect(ok({ type: "machineTake", x: 5, y: 6, slot: 4 })).toEqual({
      type: "machineTake",
      x: 5,
      y: 6,
      slot: 4,
    });
    expect(ok({ type: "machineRecipe", x: 5, y: 6, recipe: "gear" })).toEqual({
      type: "machineRecipe",
      x: 5,
      y: 6,
      recipe: "gear",
    });
    expect(ok({ type: "openMachine", x: 5, y: 6, id: 7 })).toEqual({
      type: "openMachine",
      x: 5,
      y: 6,
      id: 7,
    });
  });

  it("refuses every malformed field", () => {
    const bad = [
      { type: "machinePut", x: 5, y: 6, from: 2, item: "coal", slot: 5 }, // no slot 5
      { type: "machinePut", x: 5, y: 6, from: 2, item: "lava", slot: 1 },
      { type: "machinePut", x: 5, y: 6, from: -1, item: "coal", slot: 1 },
      { type: "machinePut", x: 5.5, y: 6, from: 2, item: "coal", slot: 1 },
      { type: "machinePut", x: 5, y: 6, from: 2, slot: 1 },
      { type: "machineTake", x: 5, y: 6, slot: 9 },
      { type: "machineTake", x: 5, y: 6 },
      { type: "machineTake", x: -1, y: 6, slot: 0 },
      { type: "machineRecipe", x: 5, y: 6 },
      { type: "machineRecipe", x: 5, y: 6, recipe: 7 },
      { type: "openMachine", x: "5", y: 6, id: 7 },
      { type: "openMachine", y: 6, id: 7 },
      { type: "openMachine", x: 5, y: 6 }, // no building id
      { type: "openMachine", x: 5, y: 6, id: -1 },
      { type: "openMachine", x: 5, y: 6, id: 1.5 },
    ];
    for (const a of bad) expect(() => parseAction(a)).toThrow(GameError);
  });
});
