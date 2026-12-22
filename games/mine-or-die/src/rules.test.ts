/** The rules, called through the definition: hand mining, chopping, crafting, items, walking, sync. */
import { createRandom, GameError } from "@games/game";
import { describe, expect, it } from "vitest";
import { game } from "./game";
import { GROUND, generateTile, MOUNTAIN, OVERLAY_TREE, observeLookups, WATER } from "./gen";
import { addItem, countItem } from "./inventory";
import type { Slot } from "./items";
import { moveStep } from "./move";
import { normaliseConfig, parseAction, parseControls } from "./parse";
import { RECIPE_LIST } from "./recipes";
import { applyEventTo, predictFrom, snapshotOf, spawnOf } from "./sync";
import { createRig, fixedRandom, type Rig } from "./testing";
import { TUNING } from "./tuning";
import { type Controls, type Head, newScratch } from "./types";
import { isBlocked, locate, tileAt } from "./world";

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const me = (rig: Rig, seat = 0) => must(rig.state.players[must(rig.ids[seat])]);
const count = (rig: Rig, item: Parameters<typeof countItem>[1], seat = 0) =>
  countItem(me(rig, seat).inv, item);
const stone = (n = 20): Slot => ({ item: "stone", n });

/** A rig with the first iron ore tile under player 0's feet. */
function onOre(kind: "iron-ore" | "coal" = "iron-ore", options = {}) {
  const rig = createRig(1, options);
  const at = must(rig.find((t) => t.ore === kind));
  rig.place(0, at.x + 0.5, at.y + 0.5);
  return { rig, ...at };
}

/** A rig with player 0 one tile west of the nearest tree. */
function besideTree(options = {}) {
  const rig = createRig(1, options);
  const at = must(rig.find((t) => t.tree));
  rig.place(0, at.x - 0.5, at.y + 0.5);
  return { rig, ...at };
}

describe("setup and config", () => {
  it("puts each player on a free tile beside the pit, all different", () => {
    const rig = createRig(4);
    const seen = new Set<string>();
    const c = rig.state.settings.side / 2;
    rig.ids.forEach((id) => {
      const p = must(rig.state.players[id]);
      expect(isBlocked(rig.state, Math.floor(p.x), Math.floor(p.y))).toBe(false);
      expect(Math.max(Math.abs(p.x - c - 0.5), Math.abs(p.y - c - 0.5))).toBeLessThanOrEqual(3.5);
      expect(p.inv).toHaveLength(15);
      seen.add(`${p.x},${p.y}`);
    });
    expect(seen.size).toBe(4);
    expect(rig.state.seats).toEqual(rig.ids);
    expect(rig.state.gen).toBe(3);
  });

  it("takes the seed from the config, else from the round's dice", () => {
    expect(createRig(1, { seed: 77 }).state.seed).toBe(77);
    const a = game.setup({
      players: [{ id: "a", name: "a" }],
      config: {},
      random: createRandom(5),
      round: 1,
    });
    const b = game.setup({
      players: [{ id: "a", name: "a" }],
      config: {},
      random: createRandom(5),
      round: 1,
    });
    expect(a.seed).toBe(b.seed);
    expect(a.settings).toEqual({
      side: 128,
      orePlenty: "normal",
      difficulty: "normal",
      dayMinutes: 30,
      priceMode: "fixed",
    });
  });

  it("validates the lobby settings", () => {
    expect(normaliseConfig(undefined)).toEqual({});
    expect(normaliseConfig({ side: 100, orePlenty: "huge", seed: -1 })).toEqual({});
    expect(normaliseConfig({ side: 256, orePlenty: "rich", seed: 9 })).toEqual({
      side: 256,
      orePlenty: "rich",
      seed: 9,
    });
  });

  it("rounds controls to 1/8 and drops bad samples", () => {
    expect(parseControls({ x: 0.3, y: -0.9 })).toEqual({ x: 0.25, y: -0.875 });
    expect(parseControls({ x: 5, y: -5 })).toEqual({ x: 1, y: -1 });
    expect(Object.is(parseControls({ x: -0.01, y: 0 })?.x, 0)).toBe(true);
    expect(parseControls({ x: Number.NaN, y: 0 })).toBeNull();
    expect(parseControls({ x: 1 })).toBeNull();
    expect(() => parseAction({ type: "nope" })).toThrow(GameError);
    expect(() => parseAction({ type: "work", x: 1.5, y: 2 })).toThrow(GameError);
  });
});

describe("hand mining", () => {
  it("takes one ore every handMineSeconds and keeps going", () => {
    const { rig, x, y } = onOre();
    rig.act(0, { type: "work", x, y });
    expect(me(rig).job).toMatchObject({ kind: "mine", x, y });
    rig.run(59);
    expect(count(rig, "iron-ore")).toBe(0);
    const events = rig.step();
    expect(count(rig, "iron-ore")).toBe(1);
    expect(events.map((e) => e.t)).toEqual(["gain"]);
    expect(events[0]).toEqual({ t: "gain", p: "p0", items: [{ item: "iron-ore", n: 1 }] });
    rig.run(60);
    expect(count(rig, "iron-ore")).toBe(2);
    expect(tileAt(rig.state, x, y).left).toBe(600 - 2);
  });

  it("stops on an empty tile", () => {
    const { rig, x, y } = onOre();
    const { key, index } = locate(x, y);
    rig.state.chunks[key] = { taken: { [index]: 599 } };
    rig.act(0, { type: "work", x, y });
    rig.run(60);
    expect(count(rig, "iron-ore")).toBe(1);
    expect(me(rig).job).toBeNull();
    expect(tileAt(rig.state, x, y).ore).toBeNull();
    expect(() => rig.act(0, { type: "work", x, y })).toThrow("Nothing to work on there.");
  });

  it("stops when the inventory cannot take the next ore, and refuses a full one", () => {
    const { rig, x, y } = onOre();
    const inv = me(rig).inv;
    for (let i = 0; i < 14; i++) inv[i] = stone();
    inv[14] = { item: "iron-ore", n: 19 };
    rig.act(0, { type: "work", x, y });
    rig.run(60);
    expect(count(rig, "iron-ore")).toBe(20);
    expect(me(rig).job).toBeNull();
    expect(() => rig.act(0, { type: "work", x, y })).toThrow("Your inventory is full.");
    expect(tileAt(rig.state, x, y).left).toBe(599);
  });

  it("stops when the player moves, but not when a wall keeps them in place", () => {
    const { rig, x, y } = onOre();
    rig.act(0, { type: "work", x, y });
    rig.run(10);
    rig.step([{ x: 1, y: 0 }]);
    expect(me(rig).job).toBeNull();
    rig.run(120);
    expect(count(rig, "iron-ore")).toBe(0);
  });

  it("keeps working when a wall holds the player in place", () => {
    const { rig, x, y } = onOre();
    rig.plant(x + 1, y);
    const flush = Math.floor((x + 1 - TUNING.playerHalf) * 256) / 256;
    rig.place(0, flush, y + 0.5);
    rig.act(0, { type: "work", x, y });
    rig.run(10, [{ x: 1, y: 0 }]);
    expect(me(rig).x).toBe(flush);
    expect(me(rig).job).toMatchObject({ left: 50 });
  });

  it("stops when another work action starts", () => {
    const { rig, x, y } = onOre();
    const other = must(
      rig.find((t, tx, ty) => t.ore !== null && Math.max(Math.abs(tx - x), Math.abs(ty - y)) === 1),
    );
    rig.act(0, { type: "work", x, y });
    rig.run(30);
    rig.act(0, { type: "work", x: other.x, y: other.y });
    expect(me(rig).job).toMatchObject({ x: other.x, y: other.y, left: 60 });
    rig.run(59);
    expect(count(rig, "iron-ore")).toBe(0);
  });

  it("keeps the job and its progress when the same tile is tapped again", () => {
    const { rig, x, y } = onOre();
    rig.act(0, { type: "work", x, y });
    rig.run(30);
    rig.act(0, { type: "work", x, y });
    expect(me(rig).job).toMatchObject({ x, y, left: 30 });
    rig.run(30);
    expect(count(rig, "iron-ore")).toBe(1);
  });

  it("refuses a tile out of reach and changes nothing", () => {
    const { rig, x, y } = onOre();
    rig.place(0, x + 0.5 + 2.75, y + 0.5);
    const before = JSON.stringify(rig.state);
    expect(() => rig.act(0, { type: "work", x, y })).toThrow("Too far away.");
    expect(JSON.stringify(rig.state)).toBe(before);
    expect(rig.events).toHaveLength(0);
  });

  it("works on ore within 2.5 tiles of the tile's centre (d180), not beyond", () => {
    expect(TUNING.reachTiles).toBe(2.5);
    const { rig, x, y } = onOre();
    rig.place(0, x + 0.5 + 2.5, y + 0.5);
    rig.act(0, { type: "work", x, y });
    expect(me(rig).job).not.toBeNull();
    expect(me(rig).face).toBe(2);
    const far = onOre();
    far.rig.place(0, far.x + 0.5 + 2.51, far.y + 0.5);
    expect(() => far.rig.act(0, { type: "work", x: far.x, y: far.y })).toThrow("Too far away.");
    expect(me(far.rig).job).toBeNull();
  });

  it("gives each ore its own item", () => {
    const { rig, x, y } = onOre("coal");
    rig.act(0, { type: "work", x, y });
    rig.run(60);
    expect(count(rig, "coal")).toBe(1);
  });
});

describe("crafting and inventory actions leave a running job alone (d179)", () => {
  function working() {
    const o = onOre();
    o.rig.give(0, "wood", 1);
    o.rig.give(0, "stone", 1);
    o.rig.act(0, { type: "work", x: o.x, y: o.y });
    o.rig.run(10);
    expect(me(o.rig).job).not.toBeNull();
    return o.rig;
  }

  it("craft: the job and the craft both progress, nothing is lost or doubled", () => {
    const rig = working();
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(me(rig).job).toMatchObject({ kind: "mine", left: 50 });
    rig.run(49);
    expect(count(rig, "iron-ore")).toBe(0);
    rig.run(1);
    expect(count(rig, "iron-ore")).toBe(1);
    // The plank craft is shorter than the mining; it has finished meanwhile.
    expect(me(rig).craft).toEqual([]);
    expect(count(rig, "wood")).toBe(0);
    expect(count(rig, "plank")).toBe(2);
    expect(count(rig, "stone")).toBe(1);
    // And the mining goes on to the next ore.
    expect(me(rig).job).toMatchObject({ kind: "mine" });
    rig.run(60);
    expect(count(rig, "iron-ore")).toBe(2);
    expect(count(rig, "plank")).toBe(2);
  });

  it("move", () => {
    const rig = working();
    rig.act(0, { type: "move", from: 0, to: 5 });
    expect(me(rig).job).toMatchObject({ left: 50 });
    rig.run(50);
    expect(count(rig, "iron-ore")).toBe(1);
  });

  it("cancelCraft: the refund comes back and the job runs on", () => {
    const rig = working();
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "cancelCraft" });
    expect(me(rig).craft).toEqual([]);
    expect(count(rig, "wood")).toBe(1);
    expect(me(rig).job).toMatchObject({ kind: "mine", left: 50 });
    rig.run(50);
    expect(count(rig, "iron-ore")).toBe(1);
  });

  it("a move keeps the job even with one free slot left, and the ore still fits", () => {
    const { rig, x, y } = onOre();
    const inv = me(rig).inv;
    for (let i = 0; i < 14; i++) inv[i] = stone();
    rig.act(0, { type: "work", x, y });
    rig.run(10);
    // A move only shuffles: the one free slot moves from 14 to 13, the ore still fits.
    rig.act(0, { type: "move", from: 13, to: 14 });
    expect(me(rig).inv.filter((s) => s === null)).toHaveLength(1);
    expect(me(rig).job).toMatchObject({ left: 50 });
    rig.run(50);
    expect(count(rig, "iron-ore")).toBe(1);
  });

  it("an inventory filled by a craft's output stops the next ore as full", () => {
    const { rig, x, y } = onOre();
    const inv = me(rig).inv;
    for (let i = 0; i < 13; i++) inv[i] = stone();
    inv[13] = { item: "wood", n: 2 };
    rig.act(0, { type: "work", x, y });
    rig.run(10);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 }); // takes 1 wood, makes 2 planks
    expect(me(rig).job).toMatchObject({ left: 50 });
    rig.run(49);
    expect(count(rig, "plank")).toBe(2);
    expect(me(rig).inv.every((s) => s !== null)).toBe(true);
    expect(me(rig).job).not.toBeNull();
    rig.run(1);
    expect(count(rig, "iron-ore")).toBe(0);
    expect(me(rig).job).toBeNull();
    expect(count(rig, "wood")).toBe(1);
  });

  it("a refused action leaves the job alone", () => {
    const rig = working();
    expect(() => rig.act(0, { type: "craft", recipe: "gear", n: 1 })).toThrow("Not enough items.");
    expect(() => rig.act(0, { type: "move", from: 9, to: 1 })).toThrow("Nothing in that slot.");
    expect(() => rig.act(0, { type: "move", from: 0, to: 99 })).toThrow("That is not a slot.");
    expect(me(rig).job).toMatchObject({ left: 50 });
  });

  it("a refused cancelCraft (no room) leaves the job alone", () => {
    const rig = working();
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "work", x: Math.floor(me(rig).x), y: Math.floor(me(rig).y) });
    const inv = me(rig).inv;
    for (let i = 0; i < 15; i++) inv[i] = stone();
    expect(() => rig.act(0, { type: "cancelCraft" })).toThrow("Make room first");
    expect(me(rig).job).not.toBeNull();
  });
});

describe("work reach", () => {
  it("refuses a far tile without building its chunk", () => {
    const rig = createRig(1, { seed: 99 });
    // A fresh seed has nothing cached; any chunk built would read the start patches.
    const lookups: unknown[] = [];
    observeLookups((l) => lookups.push(l));
    try {
      expect(() => rig.act(0, { type: "work", x: 5, y: 120 })).toThrow("Too far away.");
    } finally {
      observeLookups(null);
    }
    expect(lookups).toEqual([]);
  });
});

describe("chopping", () => {
  it("fells a tree after chopSeconds for 4 wood and, on a good roll, a sapling", () => {
    const { rig, x, y } = besideTree({ random: fixedRandom(0.1) });
    rig.act(0, { type: "work", x, y });
    rig.run(32);
    expect(count(rig, "wood")).toBe(0);
    const events = rig.step();
    expect(count(rig, "wood")).toBe(TUNING.woodPerTree);
    expect(count(rig, "sapling")).toBe(1);
    expect(events.map((e) => e.t)).toContain("gain"); // the felled tree is the world's: no tile event
    expect(tileAt(rig.state, x, y).tree).toBe(false);
    expect(me(rig).job).toBeNull();
  });

  it("gives no sapling on a bad roll", () => {
    const { rig, x, y } = besideTree({ random: fixedRandom(0.95) });
    rig.act(0, { type: "work", x, y });
    rig.run(33);
    expect(count(rig, "wood")).toBe(4);
    expect(count(rig, "sapling")).toBe(0);
  });

  it("rolls the sapling with ctx.random, once per tree", () => {
    let draws = 0;
    const random = {
      ...fixedRandom(0.5),
      next: () => {
        draws++;
        return 0.5;
      },
    };
    const { rig, x, y } = besideTree({ random });
    rig.act(0, { type: "work", x, y });
    rig.run(33);
    expect(draws).toBe(1);
  });

  it("never grows the tree back", () => {
    const { rig, x, y } = besideTree();
    rig.act(0, { type: "work", x, y });
    rig.run(33);
    rig.run(600);
    expect(tileAt(rig.state, x, y).tree).toBe(false);
  });

  it("cancels, leaving the tree, when the wood does not fit", () => {
    const { rig, x, y } = besideTree();
    rig.act(0, { type: "work", x, y });
    const inv = me(rig).inv;
    for (let i = 0; i < 15; i++) inv[i] = stone();
    rig.run(33);
    expect(me(rig).job).toBeNull();
    expect(tileAt(rig.state, x, y).tree).toBe(true);
    expect(count(rig, "wood")).toBe(0);
  });

  /** Slots 0..12 full, slot 13 has room for exactly the 4 wood, slot 14 is full. */
  function roomForWoodOnly(rig: Rig) {
    const inv = me(rig).inv;
    for (let i = 0; i < 13; i++) inv[i] = stone();
    inv[13] = { item: "wood", n: 16 };
    inv[14] = stone();
  }

  it("refuses chopping unless both the wood and a sapling fit", () => {
    const { rig, x, y } = besideTree();
    roomForWoodOnly(rig);
    const before = JSON.stringify(rig.state);
    expect(() => rig.act(0, { type: "work", x, y })).toThrow("Your inventory is full.");
    expect(JSON.stringify(rig.state)).toBe(before);
    me(rig).inv[14] = null;
    rig.act(0, { type: "work", x, y });
    expect(me(rig).job).not.toBeNull();
  });

  it("cancels at the fall, with a note, before rolling, when the room has gone", () => {
    let draws = 0;
    const random = {
      ...fixedRandom(0.1),
      next: () => {
        draws++;
        return 0.1;
      },
    };
    const { rig, x, y } = besideTree({ random });
    rig.act(0, { type: "work", x, y });
    rig.run(10);
    roomForWoodOnly(rig);
    const before = JSON.stringify(me(rig).inv);
    const events = rig.run(30);
    expect(me(rig).job).toBeNull();
    expect(events).toEqual([{ t: "note", p: "p0", text: "Your inventory is full." }]);
    expect(draws).toBe(0);
    expect(tileAt(rig.state, x, y).tree).toBe(true);
    expect(JSON.stringify(me(rig).inv)).toBe(before);
  });

  it("refuses chopping with a full inventory at the start", () => {
    const { rig, x, y } = besideTree();
    const inv = me(rig).inv;
    for (let i = 0; i < 15; i++) inv[i] = stone();
    expect(() => rig.act(0, { type: "work", x, y })).toThrow("Your inventory is full.");
  });
});

describe("gain events (d187)", () => {
  const gains = (rig: Rig) => rig.events.filter((e) => e.t === "gain");

  it("names the seat that mined, with the ore it took", () => {
    const rig = createRig(2);
    const at = must(rig.find((t) => t.ore === "coal"));
    rig.place(1, at.x + 0.5, at.y + 0.5);
    rig.act(1, { type: "work", x: at.x, y: at.y });
    rig.run(120);
    expect(gains(rig)).toEqual([
      { t: "gain", p: "p1", items: [{ item: "coal", n: 1 }] },
      { t: "gain", p: "p1", items: [{ item: "coal", n: 1 }] },
    ]);
  });

  it("gives wood and a sapling for a tree, wood alone on a bad roll", () => {
    const lucky = besideTree({ random: fixedRandom(0.1) });
    lucky.rig.act(0, { type: "work", x: lucky.x, y: lucky.y });
    lucky.rig.run(33);
    expect(gains(lucky.rig)).toEqual([
      {
        t: "gain",
        p: "p0",
        items: [
          { item: "wood", n: TUNING.woodPerTree },
          { item: "sapling", n: 1 },
        ],
      },
    ]);
    const unlucky = besideTree({ random: fixedRandom(0.95) });
    unlucky.rig.act(0, { type: "work", x: unlucky.x, y: unlucky.y });
    unlucky.rig.run(33);
    expect(gains(unlucky.rig)).toEqual([
      { t: "gain", p: "p0", items: [{ item: "wood", n: TUNING.woodPerTree }] },
    ]);
  });

  it("sends nothing for a refused job or one that stops for a full inventory", () => {
    const refused = onOre();
    refused.rig.place(0, refused.x + 0.5 + 2.75, refused.y + 0.5);
    expect(() => refused.rig.act(0, { type: "work", x: refused.x, y: refused.y })).toThrow();
    expect(gains(refused.rig)).toEqual([]);

    const mining = onOre();
    mining.rig.act(0, { type: "work", x: mining.x, y: mining.y });
    for (let i = 0; i < 15; i++) me(mining.rig).inv[i] = stone();
    mining.rig.run(120);
    expect(me(mining.rig).job).toBeNull();
    expect(gains(mining.rig)).toEqual([]);

    const chopping = besideTree();
    chopping.rig.act(0, { type: "work", x: chopping.x, y: chopping.y });
    for (let i = 0; i < 15; i++) me(chopping.rig).inv[i] = stone();
    chopping.rig.run(40);
    expect(gains(chopping.rig)).toEqual([]);
  });

  it("sends one for a finished craft, and nothing for taps, moves and refunds", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(gains(rig)).toEqual([]);
    rig.run(200);
    expect(gains(rig)).toEqual([{ t: "gain", p: "p0", items: [{ item: "plank", n: 2 }] }]);
    rig.act(0, { type: "move", from: 0, to: 6 });
    rig.give(0, "iron-plate", 4);
    rig.act(0, { type: "craft", recipe: "gear", n: 2 });
    rig.act(0, { type: "cancelCraft" });
    expect(gains(rig)).toHaveLength(1);
  });
});

describe("hand crafting (d146)", () => {
  it("takes the inputs at the tap and gives the output at the end", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 3);
    const events = rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(count(rig, "wood")).toBe(2);
    expect(events.map((e) => e.t)).toEqual(["craft"]);
    rig.run(14);
    expect(count(rig, "plank")).toBe(0);
    const done = rig.step();
    expect(count(rig, "plank")).toBe(2);
    expect(me(rig).craft).toEqual([]);
    expect(done.map((e) => e.t)).toEqual(["gain", "craft"]);
  });

  it("times every recipe from the table", () => {
    const seconds = Object.fromEntries(RECIPE_LIST.map((r) => [r.id, r.seconds]));
    expect(seconds).toEqual({
      "iron-plate": 3.2,
      "copper-plate": 3.2,
      brick: 3.2,
      plank: 0.5,
      gear: 0.5,
      wire: 0.5,
      crate: 0.5,
      motor: 2,
      "machine-kit": 10,
      belt: 0.5,
      mine: 2,
      chest: 0.5,
      splitter: 2,
      arm: 1,
      smelter: 2,
      "crafter-1": 2,
      "crafter-2": 2,
      "crafter-3": 2,
      axe: 0.5,
      pickaxe: 0.5,
    });
    // The list is in the crafting view's order: materials first, the two tools right after plank, then the buildings.
    expect(RECIPE_LIST.map((r) => r.id)).toEqual([
      "iron-plate",
      "copper-plate",
      "brick",
      "plank",
      "axe",
      "pickaxe",
      "gear",
      "wire",
      "crate",
      "motor",
      "machine-kit",
      "belt",
      "mine",
      "chest",
      "splitter",
      "arm",
      "smelter",
      "crafter-1",
      "crafter-2",
      "crafter-3",
    ]);
    expect(RECIPE_LIST.map((r) => r.ticks)).toEqual([
      96, 96, 96, 15, 15, 15, 15, 15, 15, 60, 300, 15, 60, 15, 60, 30, 60, 60, 60, 60,
    ]);
    const rig = createRig(1);
    rig.give(0, "iron-ore", 1);
    rig.give(0, "coal", 1);
    rig.act(0, { type: "craft", recipe: "iron-plate", n: 1 });
    rig.run(95);
    expect(count(rig, "iron-plate")).toBe(0);
    rig.step();
    expect(count(rig, "iron-plate")).toBe(1);
  });

  it("refuses without inputs, for a bad recipe and with a full queue, changing nothing", () => {
    const rig = createRig(1);
    const same = (fn: () => void, message: string) => {
      const before = JSON.stringify(rig.state);
      const n = rig.events.length;
      expect(fn).toThrow(message);
      expect(JSON.stringify(rig.state)).toBe(before);
      expect(rig.events).toHaveLength(n);
    };
    same(() => rig.act(0, { type: "craft", recipe: "plank", n: 1 }), "Not enough items.");
    same(() => rig.act(0, { type: "craft", recipe: "nonsense", n: 1 }), "Unknown recipe.");
    same(() => rig.act(0, { type: "craft", recipe: "toString", n: 1 }), "Unknown recipe.");
    rig.give(0, "wood", 6);
    rig.give(0, "iron-plate", 10);
    // Neighbours with the same recipe merge, so a full queue alternates.
    for (let i = 0; i < TUNING.craftQueueMax / 2; i++) {
      rig.act(0, { type: "craft", recipe: "plank", n: 1 });
      rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    }
    expect(me(rig).craft).toHaveLength(10);
    same(() => rig.act(0, { type: "craft", recipe: "plank", n: 1 }), "The queue is full.");
    expect(count(rig, "wood")).toBe(1);
  });

  it("runs a mixed queue in order, one at a time, and the second tap cannot take reserved inputs", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.give(0, "iron-plate", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(me(rig).craft.map((c) => c.recipe)).toEqual(["plank", "gear", "plank"]);
    expect(me(rig).craft.map((c) => c.left)).toEqual([15, 15, 15]);
    rig.run(15);
    expect(count(rig, "plank")).toBe(2);
    expect(count(rig, "gear")).toBe(0);
    expect(me(rig).craft.map((c) => c.recipe)).toEqual(["gear", "plank"]);
    rig.run(15);
    expect(count(rig, "gear")).toBe(1);
    rig.run(15);
    expect(count(rig, "plank")).toBe(4);
    expect(me(rig).craft).toEqual([]);

    const one = createRig(1);
    one.give(0, "wood", 1);
    one.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(() => one.act(0, { type: "craft", recipe: "plank", n: 1 })).toThrow("Not enough items.");
  });

  it("adds an output that fits exactly the last free slot", () => {
    const rig = createRig(1);
    const inv = me(rig).inv;
    for (let i = 0; i < 14; i++) inv[i] = stone();
    inv[14] = { item: "wood", n: 1 };
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.run(15);
    expect(count(rig, "plank")).toBe(2);
    expect(me(rig).craft).toEqual([]);
  });

  /** A rig whose one plank craft is finished but the output (2) has room for one only. */
  function stalled() {
    const rig = createRig(1);
    const inv = me(rig).inv;
    for (let i = 0; i < 12; i++) inv[i] = stone();
    inv[12] = stone(5);
    inv[13] = { item: "plank", n: 19 };
    inv[14] = { item: "wood", n: 1 };
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    inv[14] = stone(5); // the freed slot is taken before the craft ends
    rig.run(15);
    return rig;
  }

  it("waits at 100% when one item too many, loses nothing, and finishes after a merge", () => {
    const rig = stalled();
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 1, left: 0, held: [1] }]);
    expect(count(rig, "plank")).toBe(19);
    const quiet = rig.run(30);
    expect(quiet).toEqual([]);
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 1, left: 0, held: [1] }]);
    expect(count(rig, "plank")).toBe(19);
    rig.act(0, { type: "move", from: 14, to: 12 }); // merges 5 + 5 stone, frees slot 14
    expect(me(rig).inv[14]).toBeNull();
    const events = rig.step();
    expect(count(rig, "plank")).toBe(21);
    expect(me(rig).craft).toEqual([]);
    expect(events.map((e) => e.t)).toEqual(["gain", "craft"]);
    rig.run(10);
    expect(count(rig, "plank")).toBe(21);
  });

  it("stops the queue behind a stalled craft", () => {
    const rig = stalled();
    me(rig).inv[14] = { item: "iron-plate", n: 1 };
    rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    me(rig).inv[14] = stone(5);
    rig.run(60);
    expect(me(rig).craft).toEqual([
      { recipe: "plank", n: 1, left: 0, held: [1] },
      { recipe: "gear", n: 1, left: 15, held: [1] },
    ]);
  });
});

describe("cancelling the queue", () => {
  it("refunds every entry, the running one too, and empties the queue", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 2);
    rig.give(0, "iron-ore", 1);
    rig.give(0, "coal", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "craft", recipe: "iron-plate", n: 1 });
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.run(7);
    expect(count(rig, "wood")).toBe(0);
    const events = rig.act(0, { type: "cancelCraft" });
    expect(events.map((e) => e.t)).toEqual(["craft"]);
    expect(me(rig).craft).toEqual([]);
    expect([count(rig, "wood"), count(rig, "iron-ore"), count(rig, "coal")]).toEqual([2, 1, 1]);
    rig.run(200);
    expect(count(rig, "plank")).toBe(0);
  });

  it("is refused with 'Make room first' when the refund does not fit, changing nothing", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    const inv = me(rig).inv;
    for (let i = 0; i < 15; i++) inv[i] = stone();
    rig.run(3);
    const before = JSON.stringify(rig.state);
    const n = rig.events.length;
    expect(() => rig.act(0, { type: "cancelCraft" })).toThrow("Make room first");
    expect(JSON.stringify(rig.state)).toBe(before);
    expect(rig.events).toHaveLength(n);
  });

  it("does not cancel a finished craft that waits for room", () => {
    const rig = createRig(1);
    const inv = me(rig).inv;
    for (let i = 0; i < 12; i++) inv[i] = stone();
    inv[12] = { item: "plank", n: 20 };
    inv[13] = { item: "wood", n: 2 };
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    inv[14] = stone();
    rig.run(15);
    // The last wood is in slot 13: the second craft takes it (same group); the first waits.
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 2, left: 0, held: [2] }]);
    rig.act(0, { type: "cancelCraft" });
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 1, left: 0, held: [1] }]);
    expect(count(rig, "wood")).toBe(1);
    expect(() => rig.act(0, { type: "cancelCraft" })).not.toThrow();
    expect(me(rig).craft).toHaveLength(1);
  });

  it("does nothing on an empty queue", () => {
    const rig = createRig(1);
    expect(rig.act(0, { type: "cancelCraft" })).toEqual([]);
  });
});

describe("inventory changes while crafting", () => {
  it("moving, merging and swapping never touch the reserved inputs", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 4);
    rig.give(0, "stone", 7);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    const total = () => [count(rig, "wood"), count(rig, "stone"), count(rig, "plank")];
    expect(total()).toEqual([2, 7, 0]);
    rig.act(0, { type: "move", from: 0, to: 3 });
    rig.act(0, { type: "move", from: 1, to: 3 });
    rig.act(0, { type: "move", from: 3, to: 0 });
    expect(total()).toEqual([2, 7, 0]);
    rig.run(15);
    rig.act(0, { type: "move", from: 0, to: 9 });
    rig.run(15);
    expect(total()).toEqual([2, 7, 4]);
    expect(me(rig).craft).toEqual([]);
  });

  it("never destroys an output or a refund with a full inventory", () => {
    const rig = createRig(1);
    rig.give(0, "wood", 1);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    const inv = me(rig).inv;
    for (let i = 0; i < 15; i++) inv[i] = stone();
    rig.run(100);
    expect(me(rig).craft).toEqual([{ recipe: "plank", n: 1, left: 0, held: [1] }]);
    inv[4] = null;
    rig.run(1);
    expect(count(rig, "plank")).toBe(2);
  });
});

describe("items: move, merge and swap (d105)", () => {
  it("moves into an empty slot", () => {
    const rig = createRig(1);
    rig.give(0, "gear", 3);
    const events = rig.act(0, { type: "move", from: 0, to: 7 });
    expect(me(rig).inv[0]).toBeNull();
    expect(me(rig).inv[7]).toEqual({ item: "gear", n: 3 });
    expect(events).toEqual([]);
  });

  it("merges the same item up to 20 and leaves the rest", () => {
    const rig = createRig(1);
    const inv = me(rig).inv;
    inv[0] = { item: "plank", n: 15 };
    inv[1] = { item: "plank", n: 10 };
    rig.act(0, { type: "move", from: 0, to: 1 });
    expect(inv[1]).toEqual({ item: "plank", n: 20 });
    expect(inv[0]).toEqual({ item: "plank", n: 5 });
    rig.act(0, { type: "move", from: 0, to: 1 });
    expect(inv[0]).toEqual({ item: "plank", n: 5 });
  });

  it("swaps different items", () => {
    const rig = createRig(1);
    const inv = me(rig).inv;
    inv[0] = { item: "wood", n: 4 };
    inv[1] = { item: "coal", n: 2 };
    rig.act(0, { type: "move", from: 0, to: 1 });
    expect(inv.slice(0, 2)).toEqual([
      { item: "coal", n: 2 },
      { item: "wood", n: 4 },
    ]);
  });

  it("fills new items into the first slot with room, then the first empty slot", () => {
    const inv: Slot[] = Array.from({ length: 15 }, () => null);
    inv[2] = { item: "coal", n: 18 };
    inv[5] = { item: "coal", n: 3 };
    expect(addItem(inv, "coal", 6)).toBe(0);
    expect(inv[2]).toEqual({ item: "coal", n: 20 });
    expect(inv[5]).toEqual({ item: "coal", n: 7 });
    addItem(inv, "gear", 1);
    expect(inv[0]).toEqual({ item: "gear", n: 1 });
  });

  it("refuses a wrong seat, a bad slot, an empty source and a bad recipe", () => {
    const rig = createRig(1);
    rig.give(0, "gear", 1);
    const ctx = {
      tick: 1,
      random: createRandom(1),
      seats: rig.ids,
      emit: () => {},
      owner: null,
      keep: () => {},
      world: rig.world,
      timing: null,
    };
    expect(() =>
      game.action(rig.head, newScratch(), "stranger", { type: "move", from: 0, to: 1 }, ctx),
    ).toThrow(GameError);
    expect(() => rig.act(0, { type: "move", from: 0, to: 15 })).toThrow("That is not a slot.");
    expect(() => rig.act(0, { type: "move", from: -1, to: 2 })).toThrow("That is not a slot.");
    expect(() => rig.act(0, { type: "move", from: 4, to: 2 })).toThrow("Nothing in that slot.");
    expect(() => rig.act(0, { type: "craft", recipe: "bomb", n: 1 })).toThrow("Unknown recipe.");
    expect(() => rig.act(0, { type: "work", x: 0, y: 0 })).toThrow(GameError);
    expect(rig.events).toEqual([]);
  });
});

describe("walking", () => {
  const start = (rig: Rig) => ({ x: me(rig).x, y: me(rig).y, face: me(rig).face });
  const east: Controls = { x: 1, y: 0 };
  const west: Controls = { x: -1, y: 0 };

  it("moves at walkTilesPerSec and faces the stronger axis", () => {
    const rig = createRig(1);
    const c = rig.state.settings.side / 2;
    rig.place(0, c - 8, c - 4.5);
    rig.run(30, [east]);
    expect(me(rig).x - (c - 8)).toBeCloseTo(TUNING.walkTilesPerSec, 1);
    expect(me(rig).face).toBe(0);
    rig.run(1, [{ x: 0, y: -1 }]);
    expect(me(rig).face).toBe(3);
    rig.run(1, [{ x: 0, y: 0 }]);
    expect(me(rig).face).toBe(3);
  });

  it("scales a held vector longer than 1 down to 1", () => {
    const rig = createRig(1);
    const c = rig.state.settings.side / 2;
    rig.place(0, c - 7, c - 7);
    rig.run(20, [{ x: 1, y: 1 }]);
    const dx = me(rig).x - (c - 7);
    const dy = me(rig).y - (c - 7);
    expect(Math.hypot(dx, dy)).toBeCloseTo((TUNING.walkTilesPerSec * 20) / 30, 0);
  });

  it("stops at the pit", () => {
    const rig = createRig(1);
    const c = rig.state.settings.side / 2;
    const s = spawnOf(rig.state.settings.side, 0);
    rig.run(60, [east]);
    expect(me(rig).x).toBeLessThanOrEqual(c - 1 - TUNING.playerHalf);
    expect(me(rig).x).toBeGreaterThan(c - 1.5);
    expect(me(rig).y).toBe(s.y);
    expect(isBlocked(rig.state, c, c)).toBe(true);
  });

  it("slides along the pit when the vector is diagonal", () => {
    const rig = createRig(1);
    const c = rig.state.settings.side / 2;
    rig.run(10, [{ x: 1, y: 0.5 }]);
    expect(me(rig).x).toBeLessThanOrEqual(c - 1 - TUNING.playerHalf);
    expect(me(rig).y).toBeGreaterThan(c + 1);
  });

  it("stops at a tree", () => {
    const rig = createRig(1);
    const c = rig.state.settings.side / 2;
    rig.place(0, c - 8, c + 0.5);
    rig.plant(c - 5, c);
    rig.run(60, [east]);
    expect(me(rig).x).toBeLessThanOrEqual(c - 5 - TUNING.playerHalf);
    expect(me(rig).x).toBeGreaterThan(c - 5.5);
    rig.run(20, [west]);
    expect(me(rig).x).toBeLessThan(c - 8);
  });

  it("stops at the edge of the map", () => {
    const settings = { side: 128, orePlenty: "normal" as const };
    const seed = must(
      Array.from({ length: 200 }, (_, i) => i + 1).find((s) =>
        [0, 1, 2, 3].every((x) => {
          const t = generateTile(s, x, 3, settings);
          return t.ground === GROUND && t.overlay === 0;
        }),
      ),
    );
    const rig = createRig(1, { seed });
    rig.place(0, 3.5, 3.5);
    rig.run(60, [west]);
    expect(me(rig).x).toBeGreaterThanOrEqual(TUNING.playerHalf);
    expect(me(rig).x).toBeLessThan(0.5);
  });

  /** Two tiles in a row: free ground, then a blocked kind, found on the map of some seed. */
  function groundBeside(kind: number) {
    for (let seed = 1; seed < 200; seed++) {
      const side = 128;
      const settings = { side, orePlenty: "normal" as const };
      for (let y = 2; y < side - 2; y++) {
        for (let x = 2; x < side - 2; x++) {
          const a = generateTile(seed, x, y, settings);
          const b = generateTile(seed, x + 1, y, settings);
          if (a.ground === GROUND && a.overlay !== OVERLAY_TREE && b.ground === kind) {
            const left = generateTile(seed, x - 1, y, settings);
            if (left.ground === GROUND && left.overlay !== OVERLAY_TREE) return { seed, x, y };
          }
        }
      }
    }
    throw new Error("not found");
  }

  it.each([
    ["water", WATER],
    ["a mountain", MOUNTAIN],
  ])("stops at %s", (_name, kind) => {
    const { seed, x, y } = groundBeside(kind);
    const rig = createRig(1, { seed });
    rig.place(0, x + 0.5, y + 0.5);
    rig.run(30, [east]);
    expect(me(rig).x).toBeLessThanOrEqual(x + 1 - TUNING.playerHalf);
    expect(me(rig).x).toBeGreaterThan(x + 0.5);
    expect(isBlocked(rig.state, x + 1, y)).toBe(true);
  });

  it("moveStep gives the same pose for the same input", () => {
    const rig = createRig(1);
    const a = moveStep(rig.state, start(rig), { x: 0.5, y: -0.25 });
    const b = moveStep(rig.state, start(rig), { x: 0.5, y: -0.25 });
    expect(a).toEqual(b);
    expect(moveStep(rig.state, start(rig), { x: 0, y: 0 })).toEqual(start(rig));
  });
});

describe("snapshot, events and prediction", () => {
  /** A seeded walk of `n` samples. */
  function samples(n: number, seed: number): Controls[] {
    const rnd = createRandom(seed);
    const out: Controls[] = [];
    let held: Controls = { x: 1, y: 0 };
    for (let i = 0; i < n; i++) {
      if (i % 12 === 0) held = { x: (rnd.int(17) - 8) / 8, y: (rnd.int(17) - 8) / 8 };
      out.push(held);
    }
    return out;
  }

  it("predict over a list of samples equals the host's tick over the same samples", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const rig = createRig(2, { seed });
      const c = rig.state.settings.side / 2;
      rig.place(0, c - 5, c - 4.5);
      rig.plant(c - 3, c - 5);
      const snap = snapshotOf(rig.head);
      const list = samples(150, seed);
      // The walk reads the host's world as the page's area cache (the cache itself is the next step).
      const cache = rig.copy();
      const head = structuredClone(rig.head);
      for (let i = 0; i < list.length; i++) {
        rig.step([list[i], undefined]);
        if (i === 49 || i === list.length - 1) {
          const predicted = must(predictFrom(snap, 0, list.slice(0, i + 1), head, cache));
          expect(predicted).toEqual({ x: me(rig).x, y: me(rig).y });
        }
      }
      expect(game.predict?.(snap, 0, list, head, cache as never)).toEqual({
        x: me(rig).x,
        y: me(rig).y,
      });
    }
  });

  it("predict gives null for a seat that is not in the snapshot", () => {
    const rig = createRig(1);
    expect(predictFrom(snapshotOf(rig.head), 3, [], rig.head)).toBeNull();
  });

  it("keeps a 4-player snapshot far under 1,500 bytes, at the far end of a 65,536 map", () => {
    const rig = createRig(4, { config: { side: 65_536 } });
    rig.state.seats.forEach((id, i) => {
      const p = must(rig.state.players[id]);
      p.x = 65_000.123 + i;
      p.y = 64_999.987 - i;
      p.face = 3;
      p.job = { kind: "chop", x: 1, y: 2, left: 3 };
      p.craft = [{ recipe: "iron-plate", n: 1, left: 10, held: [1, 1] }];
    });
    const json = JSON.stringify(game.snapshot(rig.head, newScratch()));
    expect(json.length).toBeLessThan(500);
    expect(JSON.parse(json).p).toHaveLength(4);
  });

  it("shows jobs and crafts in the snapshot", () => {
    const { rig, x, y } = onOre();
    rig.give(0, "iron-ore", 1);
    rig.give(0, "coal", 1);
    rig.act(0, { type: "craft", recipe: "iron-plate", n: 1 });
    rig.act(0, { type: "work", x, y });
    rig.run(30);
    const row = must(snapshotOf(rig.head).p[0]);
    expect(row[3]).toBe(1); // mining
    expect(row[4]).toBe(128); // half way to the next ore
    expect(row[5]).toBe(0); // iron-plate, the first recipe of the list
    expect(row[6]).toBe(80); // 30 of 96 ticks
    expect(row[0] / 256).toBe(me(rig).x);
  });

  it("applyEvent brings a copy of the start head to the host's head", () => {
    const { rig, x, y } = onOre();
    const guest: Head = JSON.parse(JSON.stringify(rig.head));
    rig.give(0, "wood", 3);
    rig.give(0, "iron-plate", 2);
    rig.act(0, { type: "craft", recipe: "plank", n: 1 });
    rig.act(0, { type: "craft", recipe: "gear", n: 1 });
    rig.act(0, { type: "work", x, y });
    rig.run(200);
    rig.act(0, { type: "move", from: 0, to: 6 });
    rig.act(0, { type: "cancelCraft" });
    const kinds = new Set(rig.events.map((e) => e.t));
    expect([...kinds].sort()).toEqual(["craft", "gain"]);
    for (const e of rig.events) applyEventTo(guest, e);
    const copy = must(guest.players[must(rig.ids[0])]);
    expect(copy.craft).toEqual(me(rig).craft);
  });
});
