/**
 * The axe and the pickaxe as upgrades (d344 to d349): crafting, taking them out of buildings, what
 * is refused, leaving and joining, the page's copy, the cheat and the save.
 */
import { describe, expect, it } from "vitest";
import { canQueue } from "./craft";
import { countItem } from "./inventory";
import type { ItemId, Slot } from "./items";
import { M } from "./messages";
import { joinPlayer, leavePlayer } from "./seats";
import { applyEventTo } from "./sync";
import { createRig, type Rig } from "./testing";
import type { Head, PlayerHead } from "./types";
import { invOf } from "./worldstate";

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const player = (rig: Rig, seat = 0): PlayerHead => must(rig.head.players[rig.ids[seat] as string]);
const inv = (rig: Rig, seat = 0): Slot[] => invOf(rig.world, rig.ids[seat] as string);
const count = (rig: Rig, item: ItemId): number => countItem(inv(rig), item);

/** A player beside a building of `kind`, two tiles east of them. */
function beside(kind: "chest" | "belt" | "arm") {
  const rig = createRig(1);
  rig.place(0, 70.5, 70.5);
  rig.put(kind, 72, 70, 0);
  return rig;
}

describe("crafting a tool", () => {
  const stocked = (): Rig => {
    const rig = createRig(1);
    rig.give(0, "plank", 20);
    rig.give(0, "iron-plate", 20);
    return rig;
  };

  it("Shift or a hold queues one, and it becomes the upgrade without a slot", () => {
    const rig = stocked();
    rig.act(0, { type: "craft", recipe: "axe", n: 10 });
    expect(player(rig).craft).toMatchObject([{ recipe: "axe", n: 1 }]);
    expect(count(rig, "plank")).toBe(18);
    rig.run(30);
    expect(player(rig).axe).toBe(true);
    expect(count(rig, "axe")).toBe(0);
  });

  it("is refused while queued and once owned, and nothing is taken", () => {
    const rig = stocked();
    rig.act(0, { type: "craft", recipe: "axe", n: 1 });
    expect(() => rig.act(0, { type: "craft", recipe: "axe", n: 1 })).toThrow(M.haveTool);
    expect(canQueue({ ...player(rig), inv: inv(rig) }, "axe")).toBe(false);
    rig.run(30);
    expect(() => rig.act(0, { type: "craft", recipe: "axe", n: 1 })).toThrow(M.haveTool);
    expect(count(rig, "plank")).toBe(18);
    expect(canQueue({ ...player(rig), inv: inv(rig) }, "pickaxe")).toBe(true);
  });

  it("needs no room: a full pack still gets the upgrade", () => {
    const rig = stocked();
    rig.act(0, { type: "craft", recipe: "pickaxe", n: 1 });
    inv(rig).forEach((s, i) => {
      if (!s) inv(rig)[i] = { item: "stone", n: 20 };
    });
    rig.run(30);
    expect(player(rig).pickaxe).toBe(true);
    expect(player(rig).craft).toEqual([]);
  });

  it("tells the pages: a copy of the head takes the event", () => {
    const rig = stocked();
    const copy = structuredClone(rig.head) as Head;
    rig.act(0, { type: "craft", recipe: "axe", n: 1 });
    for (const e of rig.run(30)) applyEventTo(copy, e);
    expect(copy.players.p0?.axe).toBe(true);
    expect(copy.players.p0?.pickaxe).toBeUndefined();
  });
});

describe("a tool that lies in a building", () => {
  it("from a chest slot: the upgrade, then refused with a message", () => {
    const rig = beside("chest");
    const slots = must(rig.chestAt(72, 70));
    slots[0] = { item: "axe", n: 1 };
    slots[1] = { item: "axe", n: 1 };
    rig.act(0, { type: "machineTake", x: 72, y: 70, slot: 0 });
    expect(player(rig).axe).toBe(true);
    expect(count(rig, "axe")).toBe(0);
    expect(() => rig.act(0, { type: "machineTake", x: 72, y: 70, slot: 1 })).toThrow(M.haveTool);
    expect(must(rig.chestAt(72, 70))).toEqual([null, { item: "axe", n: 1 }, null]);
  });

  it("by a swap: the upgrade and the other item goes in; with the tool already, refused", () => {
    const rig = beside("chest");
    must(rig.chestAt(72, 70))[0] = { item: "axe", n: 1 };
    must(rig.chestAt(72, 70))[1] = { item: "axe", n: 1 };
    rig.give(0, "stone", 5);
    rig.act(0, { type: "machinePut", x: 72, y: 70, from: 0, item: "stone", slot: 0 });
    expect(player(rig).axe).toBe(true);
    expect(inv(rig).every((s) => s === null)).toBe(true);
    rig.give(0, "stone", 5);
    expect(() =>
      rig.act(0, { type: "machinePut", x: 72, y: 70, from: 0, item: "stone", slot: 1 }),
    ).toThrow(M.haveTool);
    expect(count(rig, "stone")).toBe(5);
  });

  it("Grab all items: the upgrade, once; a spare stays where it is", () => {
    const rig = beside("chest");
    const slots = must(rig.chestAt(72, 70));
    slots[0] = { item: "pickaxe", n: 1 };
    slots[1] = { item: "pickaxe", n: 1 };
    rig.act(0, { type: "grab", x: 72, y: 70 });
    expect(player(rig).pickaxe).toBe(true);
    expect(must(rig.chestAt(72, 70))).toEqual([null, { item: "pickaxe", n: 1 }, null]);
    expect(() => rig.act(0, { type: "grab", x: 72, y: 70 })).toThrow(M.haveTool);
  });

  it("removing the building: the upgrade, and a spare comes along as an item", () => {
    const rig = beside("chest");
    const slots = must(rig.chestAt(72, 70));
    slots[0] = { item: "axe", n: 1 };
    slots[1] = { item: "axe", n: 1 };
    rig.act(0, { type: "remove", x: 72, y: 70 });
    expect(player(rig).axe).toBe(true);
    expect(count(rig, "axe")).toBe(1);
    expect(count(rig, "chest")).toBe(1);
  });
});

describe("leaving with a tool in the queue", () => {
  const stone: Slot = { item: "stone", n: 20 };
  /** Seat 1 queues an axe, fills its bag (or not) and leaves; what the character keeps. */
  function leaves(fill: boolean) {
    const rig = createRig(2);
    rig.give(1, "plank", 2);
    rig.give(1, "iron-plate", 1);
    rig.act(1, { type: "craft", recipe: "axe", n: 1 });
    if (fill) inv(rig, 1).fill(stone);
    leavePlayer(rig.head, rig.world, "p1", rig.ctx());
    return { ch: must(rig.head.characters.c2), items: must(rig.world.charInv.c2) };
  }

  it("with a full bag the character gets the upgrade", () => {
    const { ch, items } = leaves(true);
    expect(ch.axe).toBe(true);
    expect(items.every((s) => s?.item === "stone" && s.n === 20)).toBe(true);
  });

  it("with room the ingredients come back and there is no upgrade", () => {
    const { ch, items } = leaves(false);
    expect(ch.axe).toBeUndefined();
    expect(countItem(items, "plank")).toBe(2);
    expect(countItem(items, "axe")).toBe(0);
  });
});

describe("a tool is the character's", () => {
  it("stays with the character on leaving, and comes back with it", () => {
    const rig = createRig(2);
    player(rig, 1).axe = true;
    const from = rig.events.length;
    leavePlayer(rig.head, rig.world, "p1", rig.ctx());
    expect(rig.head.characters.c2).toMatchObject({ axe: true });
    const left = rig.events.slice(from);
    expect(left.some((e) => e.t === "left" && e.ch?.axe === true)).toBe(true);
    rig.act(0, { type: "pick", player: "p9", character: "c2", device: "" });
    const copy = structuredClone(rig.head) as Head;
    const before = rig.events.length;
    joinPlayer(rig.head, rig.world, { id: "p9", name: "Back" }, rig.ctx());
    expect(rig.head.players.p9).toMatchObject({ axe: true });
    for (const e of rig.events.slice(before)) applyEventTo(copy, e);
    expect(copy.players.p9).toMatchObject({ axe: true });
  });
});
