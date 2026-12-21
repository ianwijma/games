/** A mine takes one chosen ore kind (1B feedback, item 11). */
import { describe, expect, it } from "vitest";
import { outputTile } from "./factory";
import type { ItemId } from "./items";
import { M } from "./messages";
import { parseAction } from "./parse";
import { createRig, type Rig } from "./testing";
import { TUNING } from "./tuning";
import type { Event } from "./types";
import { locate, oresUnder, tileAt } from "./world";

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/**
 * Spots of the generated world where several ore kinds lie under one 2 x 2 (they are rare, so they
 * are named here; each test checks what lies there first). Seed 1 unless it says otherwise.
 */
const MAJORITY = { seed: 1, x: 119, y: 12, ores: ["iron-ore:3", "coal:1"] };
const TIE_IRON = { seed: 1, x: 15, y: 99, ores: ["iron-ore:2", "copper-ore:2"] };
const TIE_COPPER = { seed: 1, x: 20, y: 100, ores: ["copper-ore:2", "coal:2"] };
const THREE = { seed: 1, x: 18, y: 98, ores: ["iron-ore:1", "copper-ore:2", "coal:1"] };
const FOUR = { seed: 4, x: 112, y: 81, ores: ["iron-ore:1", "copper-ore:1", "coal:1", "stone:1"] };
type Spot = typeof MAJORITY;

function rigAt(spot: Spot, players = 1): Rig {
  const rig = createRig(players, { seed: spot.seed });
  expect(oresUnder(rig.state, spot.x, spot.y).map((o) => `${o.item}:${o.n}`)).toEqual(spot.ores);
  return rig;
}

/** Seat `seat` stands south of the spot with a mine in slot 0 and places it. */
function build(rig: Rig, spot: Spot, ore?: ItemId, rot = 0): Event[] {
  rig.give(0, "mine", 1);
  rig.place(0, spot.x + 0.5, spot.y + 3.5);
  return rig.act(0, {
    type: "place",
    slot: 0,
    item: "mine",
    x: spot.x,
    y: spot.y,
    rot: rot as 0,
    ore,
  });
}

const mineOf = (rig: Rig, spot: Spot) => must(rig.mineAt(spot.x, spot.y));

describe("which ore a new mine takes", () => {
  it("the kind under most of its tiles", () => {
    const rig = rigAt(MAJORITY);
    build(rig, MAJORITY);
    expect(mineOf(rig, MAJORITY).ore).toBe("iron-ore");
  });

  it("a tie goes to the kind that comes first in ORE_ITEMS", () => {
    const iron = rigAt(TIE_IRON);
    build(iron, TIE_IRON);
    expect(mineOf(iron, TIE_IRON).ore).toBe("iron-ore");
    const copper = rigAt(TIE_COPPER);
    build(copper, TIE_COPPER);
    expect(mineOf(copper, TIE_COPPER).ore).toBe("copper-ore");
  });

  it("three kinds: the biggest; four single ones: the first", () => {
    const three = rigAt(THREE);
    build(three, THREE);
    expect(mineOf(three, THREE).ore).toBe("copper-ore");
    const four = rigAt(FOUR);
    build(four, FOUR);
    expect(mineOf(four, FOUR).ore).toBe("iron-ore");
  });

  it("counts only tiles that still have ore", () => {
    const rig = rigAt(MAJORITY);
    // Wear the three iron tiles out: the single coal tile is now the only ore under it.
    for (const t of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const at = { x: MAJORITY.x + t[0], y: MAJORITY.y + t[1] };
      const tile = tileAt(rig.state, at.x, at.y);
      if (tile.ore !== "iron-ore") continue;
      const { key, index } = locate(at.x, at.y);
      const delta = rig.state.chunks[key] ?? {};
      rig.state.chunks[key] = delta;
      delta.taken = { ...delta.taken, [index]: tile.left };
    }
    build(rig, MAJORITY);
    expect(mineOf(rig, MAJORITY).ore).toBe("coal");
  });

  it("takes the ore asked for among the kinds under it", () => {
    const rig = rigAt(MAJORITY);
    const events = build(rig, MAJORITY, "coal");
    expect(mineOf(rig, MAJORITY).ore).toBe("coal");
    // A guest hears of it at once.
    const { key, index } = locate(MAJORITY.x, MAJORITY.y);
    expect(events.filter((e) => e.t === "mine")).toEqual([
      { t: "mine", k: key, i: index, status: "working", ore: "coal" },
    ]);
  });

  it("refuses an ore that is not under it, and changes nothing", () => {
    const rig = rigAt(MAJORITY);
    rig.give(0, "mine", 1);
    rig.place(0, MAJORITY.x + 0.5, MAJORITY.y + 3.5);
    const before = JSON.stringify([rig.state.chunks, rig.state.nextId, rig.state.players]);
    const n = rig.events.length;
    expect(() =>
      rig.act(0, {
        type: "place",
        slot: 0,
        item: "mine",
        x: MAJORITY.x,
        y: MAJORITY.y,
        rot: 0,
        ore: "stone",
      }),
    ).toThrow(M.oreNotUnder);
    expect(JSON.stringify([rig.state.chunks, rig.state.nextId, rig.state.players])).toBe(before);
    expect(rig.events.length).toBe(n);
  });

  it("parses the ore of a place and of setMineOre, and refuses what is no ore", () => {
    const place = { type: "place", slot: 0, item: "mine", x: 1, y: 2, rot: 0 };
    expect(parseAction({ ...place, ore: "coal" })).toEqual({ ...place, ore: "coal" });
    expect(parseAction(place)).toEqual(place);
    expect(() => parseAction({ ...place, ore: "wood" })).toThrow(M.oreNotUnder);
    expect(parseAction({ type: "setMineOre", x: 1, y: 2, ore: "stone" })).toEqual({
      type: "setMineOre",
      x: 1,
      y: 2,
      ore: "stone",
    });
    expect(() => parseAction({ type: "setMineOre", x: 1, y: 2, ore: "gear" })).toThrow(
      M.oreNotUnder,
    );
    expect(() => parseAction({ type: "setMineOre", x: 1, y: 2 })).toThrow(M.oreNotUnder);
  });
});

describe("what a mine takes", () => {
  it("mines only its kind, from the fullest tile of that kind", () => {
    const rig = rigAt(MAJORITY);
    rig.put("mine", MAJORITY.x, MAJORITY.y, 0);
    const mine = mineOf(rig, MAJORITY);
    mine.ore = "coal";
    const out = outputTile({ id: 0, kind: "mine", ...MAJORITY, rot: 0, by: "p0" });
    rig.put("chest", out.x, out.y, 0);
    rig.run(TUNING.mineSecondsPerOre * 30 * 4);
    expect(must(rig.chestAt(out.x, out.y))[0]).toEqual({ item: "coal", n: 4 });
    expect(must(rig.chestAt(out.x, out.y))[1]).toBeNull();
    // Only the coal tile lost ore.
    let taken = 0;
    for (const t of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const at = { x: MAJORITY.x + t[0], y: MAJORITY.y + t[1] };
      const tile = tileAt(rig.state, at.x, at.y);
      const { key, index } = locate(at.x, at.y);
      const n = rig.state.chunks[key]?.taken?.[index] ?? 0;
      if (tile.ore === "coal") expect(n).toBe(4);
      else taken += n;
    }
    expect(taken).toBe(0);
  });

  it("is empty when its kind is used up, even with another kind left", () => {
    const rig = rigAt(MAJORITY);
    rig.put("mine", MAJORITY.x, MAJORITY.y, 0);
    mineOf(rig, MAJORITY).ore = "coal";
    for (const t of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const at = { x: MAJORITY.x + t[0], y: MAJORITY.y + t[1] };
      const tile = tileAt(rig.state, at.x, at.y);
      if (tile.ore !== "coal") continue;
      const { key, index } = locate(at.x, at.y);
      must(rig.state.chunks[key]?.taken)[index] =
        tile.left + (rig.state.chunks[key]?.taken?.[index] ?? 0);
    }
    expect(oresUnder(rig.state, MAJORITY.x, MAJORITY.y).map((o) => o.item)).toEqual(["iron-ore"]);
    const events = rig.run(TUNING.mineSecondsPerOre * 30);
    const { key, index } = locate(MAJORITY.x, MAJORITY.y);
    expect(events.filter((e) => e.t === "mine")).toEqual([
      { t: "mine", k: key, i: index, status: "empty", ore: "coal" },
    ]);
    expect(mineOf(rig, MAJORITY).held).toBeNull();
  });
});

describe("changing the ore", () => {
  it("any player changes it among the kinds still under it, and the picture says so", () => {
    const rig = rigAt(MAJORITY, 2);
    build(rig, MAJORITY);
    expect(mineOf(rig, MAJORITY).ore).toBe("iron-ore");
    rig.place(1, MAJORITY.x + 0.5, MAJORITY.y + 4.5);
    const events = rig.act(1, {
      type: "setMineOre",
      x: MAJORITY.x + 1,
      y: MAJORITY.y + 1,
      ore: "coal",
    });
    expect(mineOf(rig, MAJORITY).ore).toBe("coal");
    const { key, index } = locate(MAJORITY.x, MAJORITY.y);
    expect(events).toEqual([{ t: "mine", k: key, i: index, status: "working", ore: "coal" }]);
    // And back.
    rig.act(1, { type: "setMineOre", x: MAJORITY.x, y: MAJORITY.y, ore: "iron-ore" });
    expect(mineOf(rig, MAJORITY).ore).toBe("iron-ore");
  });

  it("keeps the ore it holds and the progress, and mines the new kind from then on", () => {
    const rig = rigAt(MAJORITY);
    rig.put("mine", MAJORITY.x, MAJORITY.y, 0);
    const mine = mineOf(rig, MAJORITY);
    mine.held = "iron-ore";
    rig.place(0, MAJORITY.x + 0.5, MAJORITY.y + 3.5);
    rig.act(0, { type: "setMineOre", x: MAJORITY.x, y: MAJORITY.y, ore: "coal" });
    expect(mine.held).toBe("iron-ore");
    expect(mine.ore).toBe("coal");
    expect(rig.events.at(-1)).toMatchObject({ t: "mine", status: "waiting", ore: "coal" });
  });

  it("refuses a kind that is not under it, one that is used up, a non-mine and a far mine", () => {
    const rig = rigAt(MAJORITY);
    rig.put("mine", MAJORITY.x, MAJORITY.y, 0);
    rig.place(0, MAJORITY.x + 0.5, MAJORITY.y + 3.5);
    const set = (x: number, y: number, ore: ItemId) =>
      rig.act(0, { type: "setMineOre", x, y, ore });
    expect(() => set(MAJORITY.x, MAJORITY.y, "stone")).toThrow(M.oreNotUnder);
    expect(() => set(MAJORITY.x + 5, MAJORITY.y + 3, "coal")).toThrow(M.notAMine);
    rig.put("belt", MAJORITY.x + 3, MAJORITY.y + 3, 0);
    expect(() => set(MAJORITY.x + 3, MAJORITY.y + 3, "coal")).toThrow(M.notAMine);
    // Used up: coal is no longer a kind under it.
    for (const t of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      const at = { x: MAJORITY.x + t[0], y: MAJORITY.y + t[1] };
      const tile = tileAt(rig.state, at.x, at.y);
      if (tile.ore !== "coal") continue;
      const { key, index } = locate(at.x, at.y);
      must(rig.state.chunks[key]?.taken)[index] =
        tile.left + (rig.state.chunks[key]?.taken?.[index] ?? 0);
    }
    expect(() => set(MAJORITY.x, MAJORITY.y, "coal")).toThrow(M.oreNotUnder);
    rig.place(0, 10.5, 10.5);
    expect(() => set(MAJORITY.x, MAJORITY.y, "iron-ore")).toThrow(M.tooFar);
    expect(mineOf(rig, MAJORITY).ore).toBe("iron-ore");
  });
});
