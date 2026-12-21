/** Chests, "Grab all items", removing with contents and craft popups (1B feedback, items 1, 3, 4, 5). */
import { describe, expect, it } from "vitest";
import { chestFull, emptyChest, putInChest } from "./contents";
import { outputTile } from "./factory";
import { pitCentre } from "./gen";
import { countItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { RECIPE_LIST } from "./recipes";
import { applyEventTo, withoutHostTruth } from "./sync";
import { createRig, type Rig } from "./testing";
import { PIT_VALUES, RECIPE_SECONDS, TUNING } from "./tuning";
import type { Event, PlayerState, Rot } from "./types";

const C = pitCentre(128);
/** A clear tile near the pit for the chest in the tests. */
const CX = C + 6;
const CY = C + 6;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const me = (rig: Rig): PlayerState => must(rig.state.players[must(rig.ids[0])]);
const stack = (item: ItemId, n: number = TUNING.stackSize): Slot => ({ item, n });
/** The slots of the chest at (CX, CY) as `[item, n]` pairs, empty ones left out. */
const held = (rig: Rig, x = CX, y = CY): [ItemId, number][] =>
  must(rig.chestAt(x, y)).flatMap((s) => (s ? [[s.item, s.n] as [ItemId, number]] : []));
/** An inventory with no room at all: every slot a full stack of wood. */
const fillInventory = (rig: Rig, except = 0): void => {
  const p = me(rig);
  p.inv = p.inv.map((_, i) => (i < except ? null : stack("wood")));
};

describe("chest: recipe and item", () => {
  it("4 planks make a chest in half a second, listed after the mine, worth nothing in the pit", () => {
    const ids = RECIPE_LIST.map((r) => r.id);
    expect(ids.indexOf("chest")).toBe(ids.indexOf("mine") + 1);
    const r = must(RECIPE_LIST.find((x) => x.id === "chest"));
    expect(r.inputs).toEqual([{ item: "plank", n: 4 }]);
    expect(r.output).toEqual({ item: "chest", n: 1 });
    expect(RECIPE_SECONDS.chest).toBe(0.5);
    expect(TUNING.chestSlots).toBe(3);
    expect(Object.keys(PIT_VALUES)).not.toContain("chest");
  });

  it("crafts from planks", () => {
    const rig = createRig(1);
    rig.give(0, "plank", 4);
    rig.act(0, { type: "craft", recipe: "chest", n: 1 });
    rig.run(20);
    expect(countItem(me(rig).inv, "chest")).toBe(1);
    expect(countItem(me(rig).inv, "plank")).toBe(0);
  });
});

describe("chest: placing and removing", () => {
  it("is placed like a belt: 1 x 1, no ore needed, three empty slots, no picture of the contents", () => {
    const rig = createRig(1);
    rig.give(0, "chest", 1);
    rig.place(0, CX + 0.5, CY + 2.5);
    const events = rig.act(0, { type: "place", slot: 0, item: "chest", x: CX, y: CY, rot: 0 });
    expect(rig.chestAt(CX, CY)).toEqual([null, null, null]);
    expect(countItem(me(rig).inv, "chest")).toBe(0);
    expect(events.map((e) => e.t)).toEqual(["inv", "build"]);
    expect(events.find((e) => e.t === "build")).toMatchObject({
      b: { kind: "chest", x: CX, y: CY },
    });
  });

  it("refuses the pit, a building and a tile out of reach", () => {
    const rig = createRig(1);
    rig.give(0, "chest", 2);
    rig.place(0, C + 0.5, C + 3.5);
    expect(() => rig.act(0, { type: "place", slot: 0, item: "chest", x: C, y: C, rot: 0 })).toThrow(
      "You cannot build there.",
    );
    rig.place(0, CX + 0.5, CY + 2.5);
    rig.act(0, { type: "place", slot: 0, item: "chest", x: CX, y: CY, rot: 0 });
    expect(() =>
      rig.act(0, { type: "place", slot: 0, item: "chest", x: CX, y: CY, rot: 0 }),
    ).toThrow("You cannot build there.");
    rig.place(0, 10.5, 10.5);
    expect(() =>
      rig.act(0, { type: "place", slot: 0, item: "chest", x: CX + 1, y: CY, rot: 0 }),
    ).toThrow("Too far away.");
  });

  it("removing a chest hands back the chest and everything in it", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    const slots = must(rig.chestAt(CX, CY));
    slots[0] = stack("iron-ore", 12);
    slots[2] = stack("coal", 3);
    rig.place(0, CX + 0.5, CY + 2.5);
    const events = rig.act(0, { type: "remove", x: CX, y: CY });
    expect(rig.chestAt(CX, CY)).toBeUndefined();
    expect(countItem(me(rig).inv, "chest")).toBe(1);
    expect(countItem(me(rig).inv, "iron-ore")).toBe(12);
    expect(countItem(me(rig).inv, "coal")).toBe(3);
    expect(events.map((e) => e.t)).toEqual(["inv", "destroy"]);
  });

  it("is refused with 'Make room first.' when it all does not fit, and nothing changes", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    must(rig.chestAt(CX, CY))[0] = stack("iron-ore", 12);
    fillInventory(rig, 1); // one free slot: the chest fits, its ore does not
    rig.place(0, CX + 0.5, CY + 2.5);
    const before = JSON.stringify([me(rig).inv, rig.chestAt(CX, CY)]);
    const n = rig.events.length;
    expect(() => rig.act(0, { type: "remove", x: CX, y: CY })).toThrow("Make room first.");
    expect(JSON.stringify([me(rig).inv, rig.chestAt(CX, CY)])).toBe(before);
    expect(rig.events.length).toBe(n);
    expect(rig.state.chunks[`${Math.floor(CX / 16)},${Math.floor(CY / 16)}`]?.b).toBeDefined();
  });

  it("an empty chest needs room for just itself", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    fillInventory(rig);
    rig.place(0, CX + 0.5, CY + 2.5);
    expect(() => rig.act(0, { type: "remove", x: CX, y: CY })).toThrow(
      "Your inventory has no room for that.",
    );
  });

  it("removing a belt takes every item on it, or is refused with nothing changed", () => {
    const rig = createRig(1);
    rig.put("belt", CX, CY, 0);
    rig.fill(CX, CY, [
      ["iron-ore", 2],
      ["coal", 2],
    ]);
    rig.place(0, CX + 0.5, CY + 2.5);
    fillInventory(rig, 1);
    expect(() => rig.act(0, { type: "remove", x: CX, y: CY })).toThrow("Make room first.");
    expect(rig.beltAt(CX, CY)?.q.length).toBe(4);
    me(rig).inv = me(rig).inv.map(() => null);
    rig.act(0, { type: "remove", x: CX, y: CY });
    expect(rig.beltAt(CX, CY)).toBeUndefined();
    expect(countItem(me(rig).inv, "iron-ore")).toBe(2);
    expect(countItem(me(rig).inv, "coal")).toBe(2);
    expect(countItem(me(rig).inv, "belt")).toBe(1);
  });

  it("removing a mine takes the ore it holds", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    must(rig.mineAt(at.x, at.y)).held = "coal";
    rig.place(0, at.x + 0.5, at.y + 3.5);
    rig.act(0, { type: "remove", x: at.x, y: at.y });
    expect(countItem(me(rig).inv, "coal")).toBe(1);
    expect(countItem(me(rig).inv, "mine")).toBe(1);
    fillInventory(rig);
    rig.put("mine", at.x, at.y, 0);
    must(rig.mineAt(at.x, at.y)).held = "coal";
    me(rig).inv[0] = null; // room for the mine, none for the ore
    expect(() => rig.act(0, { type: "remove", x: at.x, y: at.y })).toThrow("Make room first.");
    expect(must(rig.mineAt(at.x, at.y)).held).toBe("coal");
  });
});

describe("chest: guests", () => {
  it("hear of a chest by its build event, never hold its slots, and lose it with the destroy event", () => {
    const host = createRig(1);
    const guest = structuredClone(host.state);
    host.give(0, "chest", 1);
    host.place(0, CX + 0.5, CY + 2.5);
    for (const e of host.act(0, { type: "place", slot: 0, item: "chest", x: CX, y: CY, rot: 0 })) {
      applyEventTo(guest, e);
    }
    must(host.chestAt(CX, CY))[0] = stack("coal", 4);
    const chunk = (s: typeof guest) => s.chunks[`${Math.floor(CX / 16)},${Math.floor(CY / 16)}`];
    expect(chunk(guest)?.chest).toBeUndefined(); // the guest copy holds buildings only
    expect(withoutHostTruth(guest).chunks).toEqual(withoutHostTruth(host.state).chunks);
    expect(chunk(guest)?.b).toBeDefined();
    for (const e of host.act(0, { type: "remove", x: CX, y: CY })) applyEventTo(guest, e);
    expect(chunk(guest)).toBeUndefined();
    expect(withoutHostTruth(guest).chunks).toEqual(withoutHostTruth(host.state).chunks);
  });
});

describe("chest: intake", () => {
  // The belt that points at the chest, for each way it can point.
  const FROM: Record<Rot, [number, number]> = { 0: [-1, 0], 1: [0, -1], 2: [1, 0], 3: [0, 1] };

  it.each([0, 1, 2, 3] as Rot[])(
    "takes the front item of a belt pointing at it (rot %i)",
    (rot) => {
      const rig = createRig(1);
      rig.put("chest", CX, CY, 0);
      const [dx, dy] = FROM[rot];
      rig.put("belt", CX + dx, CY + dy, rot);
      rig.fill(CX + dx, CY + dy, [["iron-ore", 1]]);
      rig.step();
      expect(rig.beltAt(CX + dx, CY + dy)?.q).toEqual([]);
      expect(held(rig)).toEqual([["iron-ore", 1]]);
    },
  );

  it("does not take from a belt that points past it", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    rig.put("belt", CX - 1, CY, 1); // points +y, along the chest's side
    rig.fill(CX - 1, CY, [["iron-ore", 1]]);
    rig.run(5);
    expect(held(rig)).toEqual([]);
  });

  it("an item takes the 16 ticks a tile takes, then goes in (a lone item on a free line)", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    rig.put("belt", CX - 1, CY, 0);
    rig.fill(CX - 1, CY, [["iron-ore", 1]], 0);
    rig.run(15);
    expect(held(rig)).toEqual([]);
    rig.step();
    expect(held(rig)).toEqual([["iron-ore", 1]]);
  });

  it("stacks like an inventory: 3 stacks of one kind, the 61st waits on the belt", () => {
    const slots = emptyChest();
    for (let i = 0; i < 60; i++) expect(putInChest(slots, "iron-ore")).toBe(true);
    expect(slots).toEqual([stack("iron-ore"), stack("iron-ore"), stack("iron-ore")]);
    expect(chestFull(slots)).toBe(true);
    expect(putInChest(slots, "iron-ore")).toBe(false);
    expect(putInChest(slots, "coal")).toBe(false);
  });

  it("holds 3 kinds, then refuses a 4th but takes more of the three", () => {
    const slots = emptyChest();
    for (const item of ["iron-ore", "coal", "stone"] as ItemId[]) {
      expect(putInChest(slots, item)).toBe(true);
    }
    expect(chestFull(slots)).toBe(false); // not every slot is a full stack
    expect(putInChest(slots, "copper-ore")).toBe(false);
    expect(putInChest(slots, "coal")).toBe(true);
    expect(slots[1]).toEqual({ item: "coal", n: 2 });
  });

  it("a mine whose output tile is a chest puts its ore in", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    const out = outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot: 0, by: "p0" });
    rig.put("chest", out.x, out.y, 0);
    const mine = must(rig.mineAt(at.x, at.y));
    rig.run(TUNING.mineSecondsPerOre * 30 * 3);
    expect(held(rig, out.x, out.y)).toEqual([[mine.ore, 3]]);
    expect(mine.held).toBeNull();
  });

  it("a mine keeps its ore when the chest has no room, and the chest says Full", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    const out = outputTile({ id: 0, kind: "mine", x: at.x, y: at.y, rot: 0, by: "p0" });
    rig.put("chest", out.x, out.y, 0);
    const mine = must(rig.mineAt(at.x, at.y));
    must(rig.chestAt(out.x, out.y)).splice(0, 3, stack("wood"), stack("wood"), stack("wood"));
    const events = rig.run(TUNING.mineSecondsPerOre * 30 + 1);
    expect(mine.held).toBe(mine.ore);
    expect(held(rig, out.x, out.y)).toEqual([
      ["wood", 20],
      ["wood", 20],
      ["wood", 20],
    ]);
    expect(events.filter((e) => e.t === "chest").at(-1)).toMatchObject({ full: true });
  });

  it("a full chest blocks the belt: the item waits at the end, and goes in when there is room", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    rig.put("belt", CX - 1, CY, 0);
    must(rig.chestAt(CX, CY)).splice(0, 3, stack("wood"), stack("wood"), stack("wood"));
    rig.fill(CX - 1, CY, [["iron-ore", 2]]);
    const events = rig.run(20);
    expect(rig.beltAt(CX - 1, CY)?.q.map((e) => e[0])).toEqual(["iron-ore", "iron-ore"]);
    expect(held(rig).map((e) => e[0])).toEqual(["wood", "wood", "wood"]);
    expect(events.filter((e) => e.t === "chest")).toEqual([
      { t: "chest", k: expect.any(String), i: expect.any(Number), full: true },
    ]);
    // Room again: the player grabs a stack out.
    rig.place(0, CX + 0.5, CY + 2.5);
    rig.act(0, { type: "grab", x: CX, y: CY });
    rig.run(1);
    expect(rig.beltAt(CX - 1, CY)?.q.length).toBeLessThan(2);
  });

  it("a chest with no free slot for the kind offered says Full, and says it is not once it takes it", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    rig.put("belt", CX - 1, CY, 0);
    must(rig.chestAt(CX, CY)).splice(0, 3, stack("wood", 2), stack("coal", 2), stack("stone", 2));
    rig.fill(CX - 1, CY, [["iron-ore", 1]]);
    const said: boolean[] = [];
    for (const e of rig.run(3)) if (e.t === "chest") said.push(e.full);
    expect(said).toEqual([true]); // said once: it stays full while the item is refused
    // A coal on the belt goes in, whatever Full said before, and the chest says it is not full now.
    must(rig.beltAt(CX - 1, CY)).q = [["coal", 16]];
    const events = rig.step();
    expect(held(rig)[1]).toEqual(["coal", 3]);
    expect(events.filter((e) => e.t === "chest")).toEqual([
      { t: "chest", k: expect.any(String), i: expect.any(Number), full: false },
    ]);
  });

  it("a chest of three full stacks says Full with nothing offered", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    must(rig.chestAt(CX, CY)).splice(0, 3, stack("wood"), stack("coal"), stack("stone"));
    const events = rig.run(1);
    expect(events.filter((e) => e.t === "chest")).toMatchObject([{ full: true }]);
  });
});

describe("grab all items", () => {
  it("moves a chest's slots into the inventory and says so", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    const slots = must(rig.chestAt(CX, CY));
    slots[0] = stack("iron-ore", 7);
    slots[1] = stack("coal", 20);
    rig.place(0, CX + 0.5, CY + 2.5);
    const events = rig.act(0, { type: "grab", x: CX, y: CY });
    expect(rig.chestAt(CX, CY)).toEqual([null, null, null]);
    expect(countItem(me(rig).inv, "iron-ore")).toBe(7);
    expect(countItem(me(rig).inv, "coal")).toBe(20);
    expect(events.map((e) => e.t)).toEqual(["inv", "chest"]);
    expect(events[1]).toMatchObject({ t: "chest", full: false });
    expect(rig.chestAt(CX, CY)).toBeDefined(); // the chest stays
  });

  it("takes as much as fits and leaves the rest in the building, in order", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    const slots = must(rig.chestAt(CX, CY));
    slots[0] = stack("iron-ore", 20);
    slots[1] = stack("coal", 20);
    slots[2] = stack("stone", 20);
    // Room for two stacks only: the first two of the chest go, the last stays.
    fillInventory(rig, 2);
    rig.place(0, CX + 0.5, CY + 2.5);
    rig.act(0, { type: "grab", x: CX, y: CY });
    expect(countItem(me(rig).inv, "iron-ore")).toBe(20);
    expect(countItem(me(rig).inv, "coal")).toBe(20);
    expect(held(rig)).toEqual([["stone", 20]]);
  });

  it("splits a stack when only part of it fits", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    must(rig.chestAt(CX, CY))[0] = stack("iron-ore", 20);
    me(rig).inv = me(rig).inv.map((_, i) => (i === 0 ? stack("iron-ore", 15) : stack("wood")));
    rig.place(0, CX + 0.5, CY + 2.5);
    rig.act(0, { type: "grab", x: CX, y: CY });
    expect(countItem(me(rig).inv, "iron-ore")).toBe(20);
    expect(held(rig)).toEqual([["iron-ore", 15]]);
  });

  it("is refused with a full inventory, changing nothing", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    must(rig.chestAt(CX, CY))[0] = stack("iron-ore", 5);
    fillInventory(rig);
    rig.place(0, CX + 0.5, CY + 2.5);
    const n = rig.events.length;
    expect(() => rig.act(0, { type: "grab", x: CX, y: CY })).toThrow("Your inventory is full.");
    expect(held(rig)).toEqual([["iron-ore", 5]]);
    expect(rig.events.length).toBe(n);
  });

  it("is refused when there is nothing to grab", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    rig.put("belt", CX + 1, CY, 0);
    rig.place(0, CX + 0.5, CY + 2.5);
    expect(() => rig.act(0, { type: "grab", x: CX, y: CY })).toThrow("Nothing to grab.");
    expect(() => rig.act(0, { type: "grab", x: CX + 1, y: CY })).toThrow("Nothing to grab.");
    expect(() => rig.act(0, { type: "grab", x: CX + 3, y: CY })).toThrow("There is nothing there.");
  });

  it("is refused out of reach", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    must(rig.chestAt(CX, CY))[0] = stack("iron-ore", 5);
    rig.place(0, 10.5, 10.5);
    expect(() => rig.act(0, { type: "grab", x: CX, y: CY })).toThrow("Too far away.");
  });

  it("takes the items of a belt and says what the belt looks like now", () => {
    const rig = createRig(1);
    rig.put("belt", CX, CY, 0);
    rig.fill(CX, CY, [
      ["iron-ore", 1],
      ["coal", 2],
    ]);
    rig.place(0, CX + 0.5, CY + 2.5);
    const events = rig.act(0, { type: "grab", x: CX, y: CY });
    expect(rig.beltAt(CX, CY)?.q).toEqual([]);
    expect(countItem(me(rig).inv, "coal")).toBe(2);
    expect(countItem(me(rig).inv, "iron-ore")).toBe(1);
    expect(events.map((e) => e.t)).toEqual(["inv", "belt"]);
    expect(events[1]).toMatchObject({ t: "belt", q: [] });
  });

  it("a belt grab with room for one kind leaves the other items where they were", () => {
    const rig = createRig(1);
    rig.put("belt", CX, CY, 0);
    rig.fill(CX, CY, [
      ["iron-ore", 1],
      ["coal", 1],
      ["iron-ore", 1],
    ]);
    // Only a slot with iron ore and room: coal does not fit anywhere.
    me(rig).inv = me(rig).inv.map((_, i) => (i === 0 ? stack("iron-ore", 18) : stack("wood")));
    rig.place(0, CX + 0.5, CY + 2.5);
    rig.act(0, { type: "grab", x: CX, y: CY });
    expect(countItem(me(rig).inv, "iron-ore")).toBe(20);
    expect(rig.beltAt(CX, CY)?.q.map((e) => e[0])).toEqual(["coal"]);
  });

  it("takes the ore a mine holds", () => {
    const rig = createRig(1);
    const at = must(rig.mineSpot());
    rig.put("mine", at.x, at.y, 0);
    const mine = must(rig.mineAt(at.x, at.y));
    mine.held = "coal";
    rig.place(0, at.x + 0.5, at.y + 3.5);
    const events = rig.act(0, { type: "grab", x: at.x + 1, y: at.y + 1 }); // any tile of the mine
    expect(mine.held).toBeNull();
    expect(countItem(me(rig).inv, "coal")).toBe(1);
    expect(events.map((e) => e.t)).toEqual(["inv", "mine"]);
    expect(events[1]).toMatchObject({ t: "mine", status: "working", ore: mine.ore });
    expect(() => rig.act(0, { type: "grab", x: at.x, y: at.y })).toThrow("Nothing to grab.");
  });

  it("is not allowed outside the day", () => {
    const rig = createRig(1);
    rig.put("chest", CX, CY, 0);
    must(rig.chestAt(CX, CY))[0] = stack("iron-ore", 5);
    rig.place(0, CX + 0.5, CY + 2.5);
    rig.state.phase = "shift";
    expect(() => rig.act(0, { type: "grab", x: CX, y: CY })).toThrow("The day is over.");
  });
});

describe("craft popups", () => {
  const gains = (events: Event[]) => events.filter((e) => e.t === "gain");

  it("a finished craft says what it made, once, for the crafter", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    const events = rig.run(30);
    expect(gains(events)).toEqual([{ t: "gain", p: "p0", items: [{ item: "plank", n: 2 }] }]);
  });

  it("says nothing for a craft that is cancelled or refunded", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 2 });
    rig.run(3);
    const events = rig.act(0, { type: "cancelCraft" });
    expect(gains(events)).toEqual([]);
    expect(gains(rig.run(40))).toEqual([]);
  });

  it("says nothing for output that went to a later group", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    // Four planks make a chest: the first group's two planks go to the chest group, which waits for them.
    rig.give(0, "plank", 2);
    rig.act(0, { type: "craft", recipe: "chest", n: 1 });
    const events = rig.run(80);
    const planks = gains(events).filter(
      (e) => e.t === "gain" && e.items.some((i) => i.item === "plank"),
    );
    expect(planks).toEqual([]);
    expect(gains(events)).toEqual([{ t: "gain", p: "p0", items: [{ item: "chest", n: 1 }] }]);
  });

  it("says nothing while a finished craft waits for room", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    fillInventory(rig);
    expect(gains(rig.run(40))).toEqual([]);
    me(rig).inv[0] = null;
    expect(gains(rig.run(1))).toEqual([{ t: "gain", p: "p0", items: [{ item: "plank", n: 2 }] }]);
  });
});
