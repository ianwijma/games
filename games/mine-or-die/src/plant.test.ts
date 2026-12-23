/**
 * Planting (3B, "Planting", "Nobody is shut in", "Growth"): every refusal, the order of the
 * checks, a young tree that blocks, its two stages and its growing up, and the situations in which
 * time stands still. The real session is in `area/young.test.ts`.
 */
import { createRandom } from "@games/game";
import { describe, expect, it } from "vitest";
import { dayTicks } from "./day";
import { game } from "./game";
import { MOUNTAIN, pitCentre, WATER } from "./gen";
import { countItem } from "./inventory";
import { M } from "./messages";
import { boxFree } from "./move";
import { CLASS_GROUND, CLASS_TREES, cellOf, OVERVIEW_ALPHABET, samplePoints } from "./overview";
import { plantProblem } from "./plant";
import { fromSave, toSave } from "./saves";
import { finishDay } from "./saves.fixtures";
import { createRig, type Rig, rigFrom } from "./testing";
import { GROW_TICKS, TUNING } from "./tuning";
import type { Head } from "./types";
import { isBlocked, locate, tileAt, youngStage } from "./world";
import { invOf } from "./worldstate";

const C = pitCentre(128);
/** The tile the tests plant on, in the cleared start area, and where the planter stands. */
const T = { x: C + 6, y: C + 6 };
const HALF = GROW_TICKS / 2;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

/** Two seats; seat 0 stands two tiles south of `T` with `saplings` saplings in the pack. */
function planter(saplings = 8): Rig {
  const rig = createRig(2);
  rig.give(0, "sapling", saplings);
  rig.place(0, T.x + 0.5, T.y + 2.5);
  rig.place(1, C - 3.5, C + 0.5);
  return rig;
}

const plantAt = (rig: Rig, x: number, y: number, seat = 0, slot = 0) =>
  rig.act(seat, { type: "plant", slot, x, y });

const saplings = (rig: Rig, seat = 0): number =>
  countItem(invOf(rig.world, rig.ids[seat] as string), "sapling");

/** The chunk record and tile index of a tile. */
const recordOf = (rig: Rig, x: number, y: number) => {
  const { key, index } = locate(x, y);
  return { delta: rig.world.chunks[key], index };
};

/** The `grow` of a tile, or undefined. */
const growOf = (rig: Rig, x: number, y: number): number | undefined => {
  const { delta, index } = recordOf(rig, x, y);
  return delta?.grow?.[index];
};

const treeOf = (rig: Rig, x: number, y: number) => {
  const { delta, index } = recordOf(rig, x, y);
  return delta?.trees?.[index];
};

describe("planting a sapling", () => {
  it("takes the sapling and makes a young tree that has the whole growing time left", () => {
    const rig = planter(3);
    plantAt(rig, T.x, T.y);
    expect(saplings(rig)).toBe(2);
    expect(treeOf(rig, T.x, T.y)).toBe(2);
    expect(growOf(rig, T.x, T.y)).toBe(GROW_TICKS);
    expect(GROW_TICKS).toBe(TUNING.treeGrowMinutes * 60 * 30);
    const tile = tileAt(rig.world, T.x, T.y);
    expect(tile.tree).toBe(false); // not a full tree: no chopping
    expect(tile.young).toBe(1);
    expect(rig.state.players.p0?.job).toBeNull();
  });

  it("counts as an action of the day", () => {
    const rig = planter();
    const before = rig.world.samples.cur.p0?.act ?? 0;
    plantAt(rig, T.x, T.y);
    expect(rig.world.samples.cur.p0?.act).toBe(before + 1);
  });

  it("is not used up with the cheat free", () => {
    const rig = planter(1);
    must(rig.head.players.p0).free = true;
    plantAt(rig, T.x, T.y);
    expect(saplings(rig)).toBe(1);
    expect(treeOf(rig, T.x, T.y)).toBe(2);
  });

  it("works from a slot in the sheet, and takes the slot's one sapling", () => {
    const rig = createRig(1);
    rig.place(0, T.x + 0.5, T.y + 2.5);
    invOf(rig.world, "p0")[9] = { item: "sapling", n: 1 };
    plantAt(rig, T.x, T.y, 0, 9);
    expect(invOf(rig.world, "p0")[9]).toBeNull();
  });

  it("is a tree on the overview as soon as it is planted: a cell of young trees reads as trees", () => {
    const rig = planter(16);
    rig.world.overview.build();
    const cell = cellOf(128, T.x, T.y);
    const classOfCell = (): number =>
      OVERVIEW_ALPHABET.indexOf(rig.world.overview.liveGrid().charAt(cell)) & 7;
    expect(classOfCell()).toBe(CLASS_GROUND);
    for (const [x, y] of samplePoints(128, cell)) plantAt(rig, x, y);
    expect(classOfCell()).toBe(CLASS_TREES);
  });
});

describe("what refuses a planting", () => {
  /** The refusal, with nothing changed: the sapling is still there and no tree stands. */
  const refuses = (rig: Rig, x: number, y: number, message: string, slot = 0) => {
    const before = saplings(rig);
    const tree = treeOf(rig, x, y);
    expect(() => plantAt(rig, x, y, 0, slot)).toThrow(message);
    expect(saplings(rig)).toBe(before);
    expect(treeOf(rig, x, y)).toBe(tree);
  };

  it("an empty slot, and a slot with something else", () => {
    const rig = planter();
    refuses(rig, T.x, T.y, M.nothingInSlot, 12);
    rig.give(0, "wood", 1);
    const wood = invOf(rig.world, "p0").findIndex((s) => s?.item === "wood");
    refuses(rig, T.x, T.y, M.slotChanged, wood);
  });

  it("checks the slot before the tile", () => {
    const rig = planter();
    rig.place(0, 5.5, 5.5);
    refuses(rig, T.x, T.y, M.nothingInSlot, 12); // far away too, but the slot comes first
  });

  it("a tile further than the building reach", () => {
    const rig = planter();
    rig.place(0, T.x + 0.5, T.y + 0.5 + TUNING.buildReachTiles + 0.6);
    refuses(rig, T.x, T.y, M.tooFar);
    rig.place(0, T.x + 0.5, T.y + 0.5 + TUNING.buildReachTiles - 0.2);
    plantAt(rig, T.x, T.y); // 5.8 tiles is in reach
    expect(treeOf(rig, T.x, T.y)).toBe(2);
  });

  it("off the map", () => {
    const rig = planter();
    rig.place(0, 127.5, 64.5);
    refuses(rig, 128, 64, M.cannotPlantThere);
  });

  it("the pit", () => {
    const rig = planter();
    rig.place(0, C + 0.5, C + 3.5);
    refuses(rig, C, C, M.cannotPlantThere);
    refuses(rig, C + 1, C + 1, M.cannotPlantThere);
  });

  it("a building: a chest, and a belt too", () => {
    const rig = planter();
    rig.put("chest", T.x, T.y, 0);
    rig.put("belt", T.x + 1, T.y, 0);
    refuses(rig, T.x, T.y, M.cannotPlantThere);
    refuses(rig, T.x + 1, T.y, M.cannotPlantThere);
  });

  it("water and mountain", () => {
    const rig = planter();
    for (const ground of [WATER, MOUNTAIN]) {
      const t = must(rig.find((tile) => tile.ground === ground));
      rig.place(0, t.x + 0.5, t.y + 0.5);
      refuses(rig, t.x, t.y, M.cannotPlantThere);
    }
  });

  it("a tree", () => {
    const rig = planter();
    const t = must(rig.find((tile) => tile.tree));
    rig.place(0, t.x + 0.5, t.y + 1.5);
    refuses(rig, t.x, t.y, M.cannotPlantThere);
  });

  it("a young tree, and a tree that grew up from one", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    refuses(rig, T.x, T.y, M.cannotPlantThere);
    rig.run(GROW_TICKS);
    expect(treeOf(rig, T.x, T.y)).toBe(1);
    refuses(rig, T.x, T.y, M.cannotPlantThere);
  });

  it("ore left in the tile; an emptied ore tile and a stump are fine", () => {
    const rig = planter();
    const ore = must(rig.find((tile) => tile.ore !== null));
    rig.place(0, ore.x + 0.5, ore.y + 1.5);
    refuses(rig, ore.x, ore.y, M.cannotPlantThere);
    const o = locate(ore.x, ore.y);
    rig.world.chunks[o.key] = {
      ...rig.world.chunks[o.key],
      taken: { [o.index]: tileAt(rig.world, ore.x, ore.y).left },
    };
    expect(tileAt(rig.world, ore.x, ore.y).ore).toBeNull();
    plantAt(rig, ore.x, ore.y);
    expect(treeOf(rig, ore.x, ore.y)).toBe(2);
    // a stump: a tree that was cut
    const tree = must(rig.find((tile) => tile.tree));
    rig.place(0, tree.x + 0.5, tree.y + 1.5);
    rig.act(0, { type: "work", x: tree.x, y: tree.y });
    rig.run(40);
    expect(tileAt(rig.world, tree.x, tree.y).tree).toBe(false);
    plantAt(rig, tree.x, tree.y);
    expect(treeOf(rig, tree.x, tree.y)).toBe(2);
  });

  it("a player standing there: a seat, an unassigned character and a bot", () => {
    const rig = planter();
    rig.place(1, T.x + 0.5, T.y + 0.5);
    refuses(rig, T.x, T.y, M.playerInTheWay);
    rig.place(1, C - 3.5, C + 0.5);
    plantAt(rig, T.x, T.y);
    const other = { x: T.x + 2, y: T.y };
    rig.head.characters.c9 = {
      id: "c9",
      name: "Dee",
      x: other.x + 0.5,
      y: other.y + 0.5,
      lastDevice: "",
    };
    refuses(rig, other.x, other.y, M.playerInTheWay);
    delete rig.head.characters.c9;
    const bot = { ...other, x: other.x + 0.5, y: other.y + 0.5 };
    rig.head.bots = {
      "bot-1": {
        x: bot.x,
        y: bot.y,
        face: 0,
        controls: { x: 0, y: 0 },
        job: null,
        target: null,
        wander: null,
        think: 1_000_000,
      },
    };
    refuses(rig, other.x, other.y, M.playerInTheWay);
  });

  it("the order: reach, then the tile, then a body, then shutting in", () => {
    const rig = planter();
    const near = { x: T.x + 0.5, y: T.y + 2.5 };
    // a pit tile out of reach: the reach is told first
    expect(plantProblem(rig.world, { x: C + 0.5, y: C + 0.5 + 7 }, [], C, C)).toBe(M.tooFar);
    // a tile that cannot hold a tree with a body on it: the tile is told first
    rig.put("chest", T.x, T.y, 0);
    const standing = [{ x: T.x + 0.5, y: T.y + 0.5 }];
    expect(plantProblem(rig.world, near, standing, T.x, T.y)).toBe(M.cannotPlantThere);
    // a free tile with a body on it that would also be shut in: the body is told first
    const free = { x: T.x + 3, y: T.y };
    expect(
      plantProblem(rig.world, near, [{ x: free.x + 0.5, y: free.y + 0.5 }], free.x, free.y),
    ).toBe(M.playerInTheWay);
    expect(plantProblem(rig.world, near, [], free.x, free.y)).toBeNull();
  });

  it("both on one tile in the same tick: the first plants, the second keeps the sapling", () => {
    const rig = planter();
    rig.give(1, "sapling", 2);
    rig.place(1, T.x + 0.5, T.y - 1.5);
    plantAt(rig, T.x, T.y, 0);
    expect(() => plantAt(rig, T.x, T.y, 1)).toThrow(M.cannotPlantThere);
    expect(saplings(rig, 0)).toBe(7);
    expect(saplings(rig, 1)).toBe(2);
    expect(treeOf(rig, T.x, T.y)).toBe(2);
  });

  it("planting against building: the building first leaves no room for the tree, and the other way round", () => {
    const rig = planter();
    rig.give(0, "chest", 1);
    const chest = invOf(rig.world, "p0").findIndex((s) => s?.item === "chest");
    rig.act(0, { type: "place", slot: chest, item: "chest", x: T.x, y: T.y, rot: 0 });
    expect(() => plantAt(rig, T.x, T.y)).toThrow(M.cannotPlantThere);
    const second = { x: T.x + 2, y: T.y };
    plantAt(rig, second.x, second.y);
    expect(() =>
      rig.act(0, { type: "place", slot: chest, item: "chest", x: second.x, y: second.y, rot: 0 }),
    ).toThrow();
  });
});

describe("a young tree blocks like a tree", () => {
  it("no building on it, no walking through it and no chopping", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    // building
    rig.give(0, "chest", 1);
    const chest = invOf(rig.world, "p0").findIndex((s) => s?.item === "chest");
    expect(() =>
      rig.act(0, { type: "place", slot: chest, item: "chest", x: T.x, y: T.y, rot: 0 }),
    ).toThrow(M.cannotBuildThere);
    // walking
    expect(isBlocked(rig.world, T.x, T.y)).toBe(true);
    expect(boxFree(rig.world, T.x + 0.5, T.y + 0.5)).toBe(false);
    rig.place(0, T.x + 0.5, T.y + 1.4);
    rig.run(40, [{ x: 0, y: -1 }]);
    expect(must(rig.head.players.p0).y).toBeGreaterThanOrEqual(T.y + 1 + TUNING.playerHalf - 1e-9);
  });

  it("a tap to work says it is still growing from anywhere within building reach, tooFar beyond", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    for (const dy of [0.5, 2.5, 5.5]) {
      rig.place(0, T.x + 0.5, T.y + 0.5 + dy); // 0.5 is beside it, 2.5 at the old reach, 5.5 far
      expect(() => rig.act(0, { type: "work", x: T.x, y: T.y })).toThrow(M.stillGrowing);
    }
    rig.place(0, T.x + 0.5, T.y + 0.5 + TUNING.buildReachTiles + 0.5);
    expect(() => rig.act(0, { type: "work", x: T.x, y: T.y })).toThrow(M.tooFar);
    expect(must(rig.head.players.p0).job).toBeNull();
  });

  it("a plain far tile is still tooFar beyond the work reach, within the building reach", () => {
    const rig = planter();
    const tree = must(rig.find((tile) => tile.tree));
    rig.place(0, tree.x + 0.5, tree.y + 0.5 + 4);
    expect(() => rig.act(0, { type: "work", x: tree.x, y: tree.y })).toThrow(M.tooFar);
    rig.place(0, tree.x + 0.5, tree.y + 0.5 + 2);
    rig.act(0, { type: "work", x: tree.x, y: tree.y });
    expect(must(rig.head.players.p0).job?.kind).toBe("chop");
  });

  it("is chopped like any tree once it is full", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    rig.run(GROW_TICKS);
    expect(tileAt(rig.world, T.x, T.y)).toMatchObject({ tree: true, young: 0 });
    rig.act(0, { type: "work", x: T.x, y: T.y });
    rig.run(40);
    expect(treeOf(rig, T.x, T.y)).toBe(0);
    expect(countItem(invOf(rig.world, "p0"), "wood")).toBe(TUNING.woodPerTree);
    // a stump is left and nothing grows back by itself
    expect(growOf(rig, T.x, T.y)).toBeUndefined();
  });
});

describe("nobody is shut in", () => {
  /** The four tiles around `at`, in the order the tests plant them. */
  const around = (at: { x: number; y: number }) => [
    { x: at.x, y: at.y - 1 },
    { x: at.x, y: at.y + 1 },
    { x: at.x - 1, y: at.y },
    { x: at.x + 1, y: at.y },
  ];
  const IN = { x: T.x, y: T.y - 1 };

  it("the last tile of a ring around a seat is refused, and fine once the seat has left", () => {
    const rig = planter();
    rig.place(1, IN.x + 0.5, IN.y + 0.5);
    const ring = around(IN);
    for (const t of ring.slice(0, 3)) plantAt(rig, t.x, t.y);
    const last = must(ring[3]);
    expect(() => plantAt(rig, last.x, last.y)).toThrow(M.shutsIn);
    expect(treeOf(rig, last.x, last.y)).toBeUndefined();
    expect(saplings(rig)).toBe(8 - 3);
    rig.place(1, C - 3.5, C + 0.5);
    plantAt(rig, last.x, last.y);
    expect(treeOf(rig, last.x, last.y)).toBe(2);
  });

  it("the same ring around nobody is allowed, all four tiles", () => {
    const rig = planter();
    for (const t of around(IN)) plantAt(rig, t.x, t.y);
    expect(around(IN).every((t) => treeOf(rig, t.x, t.y) === 2)).toBe(true);
  });

  it("the last of a ring around an unassigned character is refused", () => {
    const rig = planter();
    rig.head.characters.c9 = {
      id: "c9",
      name: "Dee",
      x: IN.x + 0.5,
      y: IN.y + 0.5,
      lastDevice: "",
    };
    const ring = around(IN);
    for (const t of ring.slice(0, 3)) plantAt(rig, t.x, t.y);
    const last = must(ring[3]);
    expect(() => plantAt(rig, last.x, last.y)).toThrow(M.shutsIn);
  });

  it("the last of a ring around a bot is refused", () => {
    const rig = planter();
    rig.head.bots = {
      "bot-1": {
        x: IN.x + 0.5,
        y: IN.y + 0.5,
        face: 0,
        controls: { x: 0, y: 0 },
        job: null,
        target: null,
        wander: null,
        think: 1_000_000,
      },
    };
    const ring = around(IN);
    for (const t of ring.slice(0, 3)) plantAt(rig, t.x, t.y);
    const last = must(ring[3]);
    expect(() => plantAt(rig, last.x, last.y)).toThrow(M.shutsIn);
  });

  it("a ring of trees and buildings counts too: a tree closes what a building began", () => {
    const rig = planter();
    rig.place(1, IN.x + 0.5, IN.y + 0.5);
    const ring = around(IN);
    rig.plant(must(ring[0]).x, must(ring[0]).y); // a full tree
    rig.put("arm", must(ring[1]).x, must(ring[1]).y, 0); // an arm blocks walking
    plantAt(rig, must(ring[2]).x, must(ring[2]).y);
    expect(() => plantAt(rig, must(ring[3]).x, must(ring[3]).y)).toThrow(M.shutsIn);
  });

  it("planting inside a pocket that was closed before is allowed", () => {
    // A corridor of three tiles, shut in on all sides, with the seat in its first tile.
    const rig = planter();
    const row = [T.x, T.x + 1, T.x + 2].map((x) => ({ x, y: T.y - 3 }));
    for (let x = T.x - 1; x <= T.x + 3; x++) {
      rig.plant(x, T.y - 4);
      rig.plant(x, T.y - 2);
    }
    rig.plant(T.x - 1, T.y - 3);
    rig.plant(T.x + 3, T.y - 3);
    rig.place(1, must(row[0]).x + 0.5, must(row[0]).y + 0.5);
    rig.place(0, T.x + 1.5, T.y - 0.5);
    // the corridor is closed: the last tile may take a tree although it cuts the seat off further
    plantAt(rig, must(row[2]).x, must(row[2]).y);
    expect(treeOf(rig, must(row[2]).x, must(row[2]).y)).toBe(2);
  });

  it("the same corridor with one way out: the middle tile is refused", () => {
    const rig = planter();
    const row = [T.x, T.x + 1, T.x + 2].map((x) => ({ x, y: T.y - 3 }));
    for (let x = T.x - 1; x <= T.x + 3; x++) {
      rig.plant(x, T.y - 4);
      rig.plant(x, T.y - 2);
    }
    rig.plant(T.x - 1, T.y - 3); // the east end stays open
    rig.place(1, must(row[0]).x + 0.5, must(row[0]).y + 0.5);
    rig.place(0, T.x + 1.5, T.y - 0.5);
    expect(() => plantAt(rig, must(row[1]).x, must(row[1]).y)).toThrow(M.shutsIn);
  });

  it("a big enclosed place is no pocket: 40 tiles or more is room enough", () => {
    const rig = planter();
    // a room of 7 x 6 = 42 open tiles; its seat stays in it while the last wall tile goes in
    const x0 = T.x - 3;
    const y0 = T.y - 12;
    for (let x = x0 - 1; x <= x0 + 7; x++) {
      for (const y of [y0 - 1, y0 + 6]) rig.plant(x, y);
    }
    for (let y = y0; y < y0 + 6; y++) {
      rig.plant(x0 - 1, y);
      if (y > y0) rig.plant(x0 + 7, y);
    }
    rig.place(1, x0 + 2.5, y0 + 2.5);
    rig.place(0, x0 + 7.5, y0 + 0.5 + 3);
    plantAt(rig, x0 + 7, y0);
    expect(treeOf(rig, x0 + 7, y0)).toBe(2);
  });
});

describe("growing up", () => {
  it("is stage one, stage two at half the time and full after the whole time", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    const stage = () => {
      const { delta, index } = recordOf(rig, T.x, T.y);
      return youngStage(delta, index);
    };
    expect(stage()).toBe(1);
    rig.run(HALF - 1);
    expect(growOf(rig, T.x, T.y)).toBe(HALF + 1);
    expect(stage()).toBe(1);
    rig.step();
    expect(growOf(rig, T.x, T.y)).toBe(HALF);
    expect(stage()).toBe(2);
    expect(tileAt(rig.world, T.x, T.y)).toMatchObject({ tree: false, young: 2 });
    rig.run(HALF - 1);
    expect(growOf(rig, T.x, T.y)).toBe(1);
    expect(treeOf(rig, T.x, T.y)).toBe(2);
    rig.step();
    expect(growOf(rig, T.x, T.y)).toBeUndefined();
    expect(treeOf(rig, T.x, T.y)).toBe(1);
    expect(tileAt(rig.world, T.x, T.y)).toMatchObject({ tree: true, young: 0 });
    // the chunk keeps no empty `grow` when the last tree is up
    expect(recordOf(rig, T.x, T.y).delta?.grow).toBeUndefined();
  });

  it("several trees grow at their own pace", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    rig.run(1000);
    plantAt(rig, T.x + 2, T.y);
    expect(growOf(rig, T.x, T.y)).toBe(GROW_TICKS - 1000);
    expect(growOf(rig, T.x + 2, T.y)).toBe(GROW_TICKS);
    rig.run(GROW_TICKS - 1000);
    expect(treeOf(rig, T.x, T.y)).toBe(1);
    expect(growOf(rig, T.x + 2, T.y)).toBe(1000);
  });

  it("grows with nobody near and no page: the host steps every chunk", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    rig.place(0, 10.5, 10.5);
    rig.place(1, 12.5, 12.5);
    rig.run(500);
    expect(growOf(rig, T.x, T.y)).toBe(GROW_TICKS - 500);
  });
});

describe("time that stands still", () => {
  /** A rig with a tree planted and 100 ticks grown; returns the `grow` it must keep. */
  function growing(): { rig: Rig; grow: number } {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    rig.run(100);
    return { rig, grow: must(growOf(rig, T.x, T.y)) };
  }

  it("at the day's end, and again the next day with the same rest", () => {
    const { rig, grow } = growing();
    finishDay(rig); // the day ends in this very tick: its clock tick still grew the tree
    expect(growOf(rig, T.x, T.y)).toBe(grow - 1);
    // continueDay ran: day 2 is on. Go back to the end of day 2 to look at the shift in between.
    rig.state.earned = rig.state.quota;
    rig.state.dayTick = dayTicks(rig.state.settings.dayMinutes) - 1;
    rig.step();
    expect(rig.state.phase).toBe("shift");
    const held = must(growOf(rig, T.x, T.y));
    rig.run(500);
    expect(growOf(rig, T.x, T.y)).toBe(held);
    rig.act(0, { type: "continueDay" });
    rig.run(10);
    expect(growOf(rig, T.x, T.y)).toBe(held - 10);
  });

  it("jumping the day clock does not move the growth (the dayEnd cheat)", () => {
    const { rig, grow } = growing();
    rig.state.dayTick += 5000;
    rig.run(10);
    expect(growOf(rig, T.x, T.y)).toBe(grow - 10);
  });

  it("while the room waits on the slip", () => {
    const { rig, grow } = growing();
    rig.head.waiting = true;
    const ticks = rig.world.area.ticks;
    rig.run(500);
    expect(rig.world.area.ticks).toBe(ticks + 500); // the world's tick went on
    expect(growOf(rig, T.x, T.y)).toBe(grow);
    delete rig.head.waiting;
    rig.run(10);
    expect(growOf(rig, T.x, T.y)).toBe(grow - 10);
  });

  it("at the cheat rate 0, and at the end of the run", () => {
    const { rig, grow } = growing();
    rig.head.rate = 0;
    const ticks = rig.world.area.ticks;
    rig.run(500);
    expect(rig.world.area.ticks).toBe(ticks + 500);
    expect(growOf(rig, T.x, T.y)).toBe(grow);
    delete rig.head.rate;
    rig.head.phase = "over";
    rig.run(500);
    expect(growOf(rig, T.x, T.y)).toBe(grow);
  });

  it("at a cheat rate of 2 to 10 many times faster; the host's world tick plays no part", () => {
    const { rig, grow } = growing();
    rig.head.rate = 5;
    rig.world.area.ticks += 1_000_000; // a world tick that jumped: growth must not read it
    rig.run(100);
    expect(growOf(rig, T.x, T.y)).toBe(grow - 500);
  });
});

describe("save and load in the middle of growing", () => {
  /** What a save and a load of the world make of a rig, as a rig that goes on. */
  function reloaded(rig: Rig): Rig {
    const json = JSON.parse(JSON.stringify(toSave(rig.head, rig.world)));
    const loaded = fromSave(json, { gameVersion: 18 });
    const head: Head = structuredClone(loaded.head);
    delete head.waiting;
    const world = must(game.world).create({ config: {}, seed: 0, save: loaded.world });
    return rigFrom(head, world, { random: createRandom(head.seed + 1) });
  }

  it("keeps the rest of the time, and the tree is full after the rest", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    rig.run(2000);
    const copy = reloaded(rig);
    expect(growOf(copy, T.x, T.y)).toBe(GROW_TICKS - 2000);
    copy.run(GROW_TICKS - 2001);
    expect(growOf(copy, T.x, T.y)).toBe(1);
    copy.step();
    expect(treeOf(copy, T.x, T.y)).toBe(1);
  });

  it("goes on as a world that never was saved", () => {
    const control = planter();
    plantAt(control, T.x, T.y);
    control.run(HALF - 3);
    const copy = reloaded(control);
    control.run(10);
    copy.run(10);
    expect(growOf(copy, T.x, T.y)).toBe(growOf(control, T.x, T.y));
    expect(youngStage(recordOf(copy, T.x, T.y).delta, recordOf(copy, T.x, T.y).index)).toBe(2);
  });

  it("a tree that was cut leaves nothing in the save", () => {
    const rig = planter();
    plantAt(rig, T.x, T.y);
    rig.run(GROW_TICKS);
    rig.act(0, { type: "work", x: T.x, y: T.y });
    rig.run(40);
    const copy = reloaded(rig);
    expect(treeOf(copy, T.x, T.y)).toBe(0);
    expect(growOf(copy, T.x, T.y)).toBeUndefined();
  });
});
