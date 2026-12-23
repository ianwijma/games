/**
 * Tools (3B, "Tools"; upgrades d344 to d349): the iron axe and pickaxe take `toolSpeed` off a job a
 * tick, never change crafting, and show on the snapshot row while they work. The items still lie in
 * buildings, one to a slot.
 */
import { describe, expect, it } from "vitest";
import { work } from "./act";
import { ownInventory } from "./area/guest";
import { link, rigOf } from "./area/link";
import { putInChest } from "./contents";
import { game } from "./game";
import { addItem, countItem, moveSlot } from "./inventory";
import { ITEM_IDS, ORE_ITEMS, type Slot, stackSize } from "./items";
import { jobTicks } from "./step";
import { modeOfRow } from "./sync";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import { type BotHead, FLAG_TOOL, type Upgrades } from "./types";
import type { Tool } from "./upgrades";
import { invOf } from "./worldstate";

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const inv = (rig: Rig, seat = 0): Slot[] => invOf(rig.world, rig.ids[seat] as string);

/** Gives a seat the iron tool. */
const iron = (rig: Rig, tool: Tool, seat = 0): void => {
  must(rig.head.players[rig.ids[seat] as string])[tool] = true;
};

/** Ore of any kind in a pack. */
const ores = (pack: readonly Slot[]): number =>
  ORE_ITEMS.reduce((n, item) => n + countItem(pack, item), 0);

/** Puts the player beside the nearest tree or ore and starts the work; returns the tile. */
function startWork(rig: Rig, what: "tree" | "ore", seat = 0): { x: number; y: number } {
  const t = must(rig.find((tile) => (what === "tree" ? tile.tree : tile.ore !== null)));
  rig.place(seat, t.x + 0.5, t.y + 1.5);
  rig.act(seat, { type: "work", x: t.x, y: t.y });
  return t;
}

/** Ticks until the work gave something: the wood of a tree or the first ore. */
function ticksTaken(rig: Rig, what: "tree" | "ore"): number {
  startWork(rig, what);
  const done = () => (what === "tree" ? countItem(inv(rig), "wood") > 0 : ores(inv(rig)) > 0);
  let n = 0;
  while (!done() && n < 500) {
    rig.step();
    n += 1;
  }
  return n;
}

/** A bot standing beside the nearest tree, with these upgrades, working on it. */
function botChopping(rig: Rig, upgrades: Upgrades): BotHead {
  const tree = must(rig.find((tile) => tile.tree));
  const bot: BotHead = {
    x: tree.x + 0.5,
    y: tree.y + 1.5,
    face: 3,
    controls: { x: 0, y: 0 },
    job: null,
    target: null,
    wander: null,
    think: 1_000_000,
    ...upgrades,
  };
  rig.head.bots = { "bot-1": bot };
  work(rig.world, bot, invOf(rig.world, "bot-1"), { type: "work", x: tree.x, y: tree.y });
  return bot;
}

const AXE: Slot = { item: "axe", n: 1 };

describe("tool speed", () => {
  it("the tools are items, one to a slot, at the end of the list", () => {
    expect(ITEM_IDS.slice(-2)).toEqual(["axe", "pickaxe"]);
    expect(stackSize("axe")).toBe(1);
    expect(stackSize("pickaxe")).toBe(1);
    expect(stackSize("plank")).toBe(TUNING.stackSize);
    expect(TUNING.toolSpeed).toBe(2);
  });

  it("a tree takes 33 ticks with the starter axe and 17 with the iron one, which takes no slot", () => {
    expect(jobTicks("chop")).toBe(33);
    expect(ticksTaken(createRig(1), "tree")).toBe(33);
    const rig = createRig(1);
    iron(rig, "axe");
    expect(ticksTaken(rig, "tree")).toBe(17);
    expect(countItem(inv(rig), "axe")).toBe(0);
  });

  it("an ore takes 60 ticks with the starter pickaxe and 30 with the iron one", () => {
    expect(jobTicks("mine")).toBe(60);
    expect(ticksTaken(createRig(1), "ore")).toBe(60);
    const rig = createRig(1);
    iron(rig, "pickaxe");
    expect(ticksTaken(rig, "ore")).toBe(30);
  });

  it("the wrong tool does nothing, and neither does a tool item in a slot", () => {
    const pick = createRig(1);
    iron(pick, "pickaxe");
    expect(ticksTaken(pick, "tree")).toBe(33);
    const axe = createRig(1);
    iron(axe, "axe");
    expect(ticksTaken(axe, "ore")).toBe(60);
    const spare = createRig(1);
    inv(spare)[0] = AXE;
    expect(ticksTaken(spare, "tree")).toBe(33);
  });

  it("the next ore of the same job comes at the tool's speed too", () => {
    const rig = createRig(1);
    iron(rig, "pickaxe");
    startWork(rig, "ore");
    rig.run(30);
    expect(ores(inv(rig))).toBe(1);
    rig.run(30);
    expect(ores(inv(rig))).toBe(2);
  });

  it("a tool that arrives in the middle of a job counts from the next tick; the progress stays right", () => {
    const rig = createRig(1);
    startWork(rig, "tree");
    const p = must(rig.head.players.p0);
    const left = () => must(p.job).left;
    const progress = () => must(game.snapshot(rig.head, rig.scratch).p[0])[4];
    rig.run(10); // the starter axe: 33 - 10 = 23 left
    expect(left()).toBe(23);
    const before = progress();
    iron(rig, "axe");
    rig.step();
    expect(left()).toBe(21); // two off in the first tick with the iron axe
    expect(progress()).toBeGreaterThan(before);
    rig.run(10); // 21 - 20 = 1 left
    expect(left()).toBe(1);
    rig.step();
    expect(p.job).toBeNull();
    expect(countItem(inv(rig), "wood")).toBe(TUNING.woodPerTree);
  });

  it("bots run the same code: a bot with the iron axe chops in 17 ticks, one without in 33", () => {
    for (const [upgrades, ticks] of [
      [{ axe: true }, 17],
      [{}, 33],
    ] as const) {
      const rig = createRig(1);
      const bot = botChopping(rig, upgrades);
      let n = 0;
      while (bot.job && n < 100) {
        rig.step();
        n += 1;
      }
      expect(n).toBe(ticks);
      expect(countItem(invOf(rig.world, "bot-1"), "wood")).toBe(TUNING.woodPerTree);
    }
  });

  it("crafting is as fast as ever with both iron tools", () => {
    const rig = createRig(1);
    iron(rig, "axe");
    iron(rig, "pickaxe");
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.run(14);
    expect(countItem(inv(rig), "plank")).toBe(0);
    rig.step();
    expect(countItem(inv(rig), "plank")).toBe(2);
  });

  it("an axe and a pickaxe are made from planks and iron plates by hand, worth nothing in the pit", () => {
    const rig = createRig(1);
    rig.give(0, "plank", 4);
    rig.give(0, "iron-plate", 3);
    rig.act(0, { type: "craft", recipe: "axe", n: 1 });
    rig.act(0, { type: "craft", recipe: "pickaxe", n: 1 });
    rig.run(30);
    expect(must(rig.head.players.p0)).toMatchObject({ axe: true, pickaxe: true });
    expect(inv(rig).every((s) => s === null)).toBe(true);
    expect(Object.keys(rig.head.prices)).not.toContain("axe");
    expect(Object.keys(rig.head.prices)).not.toContain("pickaxe");
  });
});

describe("a tool item is one to a slot", () => {
  it("the inventory stacks no tools: three axes take three slots", () => {
    const pack = inv(createRig(1));
    expect(addItem(pack, "axe", 3)).toBe(0);
    expect(pack.filter((s) => s?.item === "axe").map((s) => s?.n)).toEqual([1, 1, 1]);
  });

  it("a full pack of tools takes no more", () => {
    const pack = inv(createRig(1));
    expect(addItem(pack, "pickaxe", TUNING.inventorySlots + 2)).toBe(2);
  });

  it("moving a tool onto another of its kind merges nothing; onto an empty slot it moves", () => {
    const pack = inv(createRig(1));
    pack[0] = AXE;
    pack[1] = AXE;
    expect(moveSlot(pack, 0, 1)).toBe(false);
    expect(pack.slice(0, 2)).toEqual([AXE, AXE]);
    expect(moveSlot(pack, 0, 2)).toBe(true);
    expect(pack[2]).toEqual(AXE);
  });

  it("a chest takes one tool a slot: three in three slots, the fourth does not fit", () => {
    const slots: Slot[] = [null, null, null];
    expect([1, 2, 3, 4].map(() => putInChest(slots, "axe"))).toEqual([true, true, true, false]);
    expect(slots.map((s) => s?.n)).toEqual([1, 1, 1]);
  });

  it("the move action never builds a stack of two tools", () => {
    const rig = createRig(1);
    rig.give(0, "axe", 2);
    rig.act(0, { type: "move", from: 0, to: 1 });
    expect(inv(rig).slice(0, 2)).toEqual([AXE, AXE]);
  });

  it("the guest's check takes a tool alone in a slot and refuses a stack of two", () => {
    const ok = rigOf(2);
    inv(ok, 1)[0] = AXE;
    const good = link(ok, 1);
    good.step();
    expect(ownInventory(good.cache)?.[0]).toEqual(AXE);
    const bad = rigOf(2);
    inv(bad, 1)[0] = { item: "pickaxe", n: 2 };
    const evil = link(bad, 1);
    evil.step();
    expect(ownInventory(evil.cache)).toBeNull();
  });
});

describe("the tool bit on the snapshot row", () => {
  /** The row of a snapshot the game makes from its head and scratch, after real ticks. */
  const row = (rig: Rig, seat: number) => must(game.snapshot(rig.head, rig.scratch).p[seat]);
  const tooled = (rig: Rig, seat: number): boolean => ((row(rig, seat)[7] ?? 0) & FLAG_TOOL) !== 0;

  it("is on while a job runs with the iron tool, and off with the starter, the wrong tool and when it ends", () => {
    const rig = createRig(1);
    startWork(rig, "tree");
    rig.step();
    expect(tooled(rig, 0)).toBe(false);
    expect(row(rig, 0)).toHaveLength(7); // the starter axe: no `f` at all
    iron(rig, "pickaxe");
    rig.step();
    expect(tooled(rig, 0)).toBe(false); // the wrong tool
    iron(rig, "axe");
    rig.step();
    expect(tooled(rig, 0)).toBe(true);
    rig.run(20);
    expect(must(rig.head.players.p0).job).toBeNull();
    expect(tooled(rig, 0)).toBe(false); // the job is over
  });

  it("goes off when the carrier walks away and the job stops", () => {
    const rig = createRig(1);
    iron(rig, "axe");
    startWork(rig, "tree");
    rig.step();
    expect(tooled(rig, 0)).toBe(true);
    rig.step([{ x: 0, y: 1 }]);
    expect(must(rig.head.players.p0).job).toBeNull();
    expect(tooled(rig, 0)).toBe(false);
  });

  it("is each seat's own: one seat with the iron tool, another with the starter", () => {
    const rig = createRig(2);
    iron(rig, "axe");
    const first = startWork(rig, "tree", 0);
    const other = must(rig.find((tile, x, y) => tile.tree && (x !== first.x || y !== first.y)));
    rig.place(1, other.x + 0.5, other.y + 1.5);
    rig.act(1, { type: "work", x: other.x, y: other.y });
    rig.step();
    expect(tooled(rig, 0)).toBe(true);
    expect(tooled(rig, 1)).toBe(false);
  });

  it("is there for a bot too, in its row after the seats", () => {
    const rig = createRig(1);
    const bot = botChopping(rig, {});
    rig.step();
    expect(bot.job).not.toBeNull();
    expect(tooled(rig, 1)).toBe(false);
    bot.axe = true;
    rig.step();
    expect(tooled(rig, 1)).toBe(true);
    expect(tooled(rig, 0)).toBe(false);
  });

  it("is no cheat flag: how the walk is read does not change", () => {
    const rig = createRig(1);
    iron(rig, "axe");
    startWork(rig, "tree");
    rig.step();
    expect(tooled(rig, 0)).toBe(true);
    expect(modeOfRow(row(rig, 0))).toEqual({ speed: 1, ghost: false });
  });
});
