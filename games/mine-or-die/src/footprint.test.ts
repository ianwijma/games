/** Footprints of the 2 x 2 smelter and the 3 x 3 crafters (spec 3A, "Tables"): lookup, walking, placing. */
import { GameError } from "@games/game";
import { describe, expect, it } from "vitest";
import { blockedIn, encodeContent } from "./area/chunk";
import { footprint } from "./factory";
import { countItem } from "./inventory";
import { M } from "./messages";
import { createRig, type Rig } from "./testing";
import type { BuildingKind } from "./types";
import { buildingAt, isBlocked } from "./world";
import { invOf } from "./worldstate";

const ALL3 = ["crafter-1", "crafter-2", "crafter-3"] as const;

/** The tiles a 3 x 3 with its corner at (x, y) covers, written out. */
const nine = (x: number, y: number): [number, number][] => [
  [x, y],
  [x + 1, y],
  [x + 2, y],
  [x, y + 1],
  [x + 1, y + 1],
  [x + 2, y + 1],
  [x, y + 2],
  [x + 1, y + 2],
  [x + 2, y + 2],
];

describe("the blocked tiles a page gets", () => {
  /** Whether the chunk payload says that tile (x, y) is blocked. */
  const told = (rig: Rig, x: number, y: number): boolean => {
    const content = encodeContent(rig.world, Math.floor(x / 16), Math.floor(y / 16), {});
    return blockedIn(content.bl, (y % 16) * 16 + (x % 16));
  };

  it("has all 9 tiles of a crafter, inside a chunk and over the corner of four chunks", () => {
    // (70, 58) lies inside chunk (4, 3). (78, 62) covers x 78 to 80 and y 62 to 64: chunk edges at
    // 80 and 64, so its last tile (80, 64) is alone in chunk (5, 4).
    for (const [x0, y0] of [
      [70, 58],
      [78, 62],
    ] as const) {
      const rig = createRig(1);
      for (const [x, y] of nine(x0, y0)) expect(told(rig, x, y), `${x},${y} before`).toBe(false);
      rig.put("crafter-3", x0, y0, 0);
      for (const [x, y] of nine(x0, y0)) expect(told(rig, x, y), `${x},${y}`).toBe(true);
    }
  });
});

describe("buildingAt for a 3 x 3 and a 2 x 2", () => {
  it("every one of the 9 tiles of a crafter finds it, and the tiles around it do not", () => {
    for (const kind of ALL3) {
      const rig = createRig(1);
      const b = rig.put(kind, 70, 58, 0);
      for (const [x, y] of nine(70, 58)) expect(buildingAt(rig.world, x, y)).toBe(b);
      for (const [x, y] of [
        [69, 58],
        [73, 58],
        [70, 57],
        [70, 61],
        [69, 57],
        [73, 61],
        [73, 57],
        [69, 61],
      ] as const) {
        expect(buildingAt(rig.world, x, y)).toBeUndefined();
      }
    }
  });

  it("a smelter covers 4 tiles", () => {
    const rig = createRig(1);
    const b = rig.put("smelter", 70, 58, 0);
    for (const [x, y] of [
      [70, 58],
      [71, 58],
      [70, 59],
      [71, 59],
    ] as const) {
      expect(buildingAt(rig.world, x, y)).toBe(b);
    }
    expect(buildingAt(rig.world, 72, 58)).toBeUndefined();
    expect(buildingAt(rig.world, 70, 60)).toBeUndefined();
  });

  it("also over a chunk edge and a chunk corner (chunks are 16 tiles: 80 is an edge)", () => {
    // Origin (79, 79): the 9 tiles lie in four chunks. Origin (79, 70): in two.
    for (const [ox, oy] of [
      [79, 79],
      [79, 70],
      [70, 79],
    ] as const) {
      const rig = createRig(1);
      const b = rig.put("crafter-3", ox, oy, 0);
      for (const [x, y] of nine(ox, oy)) expect(buildingAt(rig.world, x, y)).toBe(b);
      expect(buildingAt(rig.world, ox + 3, oy)).toBeUndefined();
      expect(buildingAt(rig.world, ox - 1, oy + 2)).toBeUndefined();
    }
    const rig = createRig(1);
    const s = rig.put("smelter", 79, 79, 0);
    for (const [x, y] of [
      [79, 79],
      [80, 79],
      [79, 80],
      [80, 80],
    ] as const) {
      expect(buildingAt(rig.world, x, y)).toBe(s);
    }
  });

  it("touching machines each keep their own tiles", () => {
    const rig = createRig(1);
    const smelter = rig.put("smelter", 70, 58, 0); // 70..71 x 58..59
    const crafter = rig.put("crafter-1", 72, 58, 0); // 72..74 x 58..60
    expect(buildingAt(rig.world, 71, 59)).toBe(smelter);
    expect(buildingAt(rig.world, 72, 58)).toBe(crafter);
    expect(buildingAt(rig.world, 72, 59)).toBe(crafter);
    expect(buildingAt(rig.world, 71, 60)).toBeUndefined();
    expect(buildingAt(rig.world, 74, 60)).toBe(crafter);
  });

  it("the footprint lists the tiles row by row", () => {
    expect(footprint("crafter-2", 5, 6).map((t) => [t.x, t.y])).toEqual(nine(5, 6));
    expect(footprint("smelter", 5, 6).map((t) => [t.x, t.y])).toEqual([
      [5, 6],
      [6, 6],
      [5, 7],
      [6, 7],
    ]);
  });
});

describe("walking and placing", () => {
  it("all 9 tiles of a crafter block walking, and the ground beside it does not", () => {
    const rig = createRig(1);
    rig.put("crafter-1", 70, 58, 0);
    for (const [x, y] of nine(70, 58)) expect(isBlocked(rig.world, x, y)).toBe(true);
    expect(isBlocked(rig.world, 73, 58)).toBe(false);
    expect(isBlocked(rig.world, 70, 61)).toBe(false);
  });

  /** A rig with the player at (66.5, 61.5) holding one of each machine item and a stack of chests. */
  function placer(): Rig {
    const rig = createRig(1);
    rig.place(0, 68.5, 61.5);
    rig.give(0, "chest", 20);
    for (const kind of ["smelter", "crafter-1", "crafter-2", "crafter-3"] as const) {
      rig.give(0, kind, 1);
    }
    return rig;
  }

  const slotOf = (rig: Rig, item: string): number =>
    invOf(rig.world, "p0").findIndex((s) => s?.item === item);

  function placeAt(rig: Rig, kind: BuildingKind, x: number, y: number): void {
    rig.act(0, { type: "place", slot: slotOf(rig, kind), item: kind, x, y, rot: 0 });
  }

  it("places a crafter on 9 free tiles with an empty machine record, using up the item", () => {
    const rig = placer();
    placeAt(rig, "crafter-2", 70, 58);
    expect(rig.machineAt(70, 58)).toEqual({ in: [], out: 0, t: 0 });
    expect(countItem(invOf(rig.world, "p0"), "crafter-2")).toBe(0);
    for (const [x, y] of nine(70, 58)) expect(buildingAt(rig.world, x, y)?.kind).toBe("crafter-2");
  });

  it("places a smelter the same way", () => {
    const rig = placer();
    placeAt(rig, "smelter", 70, 58);
    expect(rig.machineAt(70, 58)).toEqual({ in: [], out: 0, t: 0 });
    expect(buildingAt(rig.world, 71, 59)?.kind).toBe("smelter");
  });

  it("refuses to place anything over any one of the 9 tiles", () => {
    const rig = placer();
    placeAt(rig, "crafter-3", 70, 58);
    for (const [x, y] of nine(70, 58)) {
      expect(() => placeAt(rig, "chest", x, y)).toThrow(new GameError(M.cannotBuildThere));
    }
    expect(countItem(invOf(rig.world, "p0"), "chest")).toBe(20);
  });

  it("refuses a machine that shares even one tile with another", () => {
    const rig = placer();
    rig.place(0, 71.5, 61.5);
    placeAt(rig, "crafter-3", 70, 58); // 70..72 x 58..60
    // each of these 3 x 3 / 2 x 2 touches the first with exactly one tile
    expect(() => placeAt(rig, "crafter-1", 72, 60)).toThrow(new GameError(M.cannotBuildThere));
    expect(() => placeAt(rig, "crafter-2", 68, 56)).toThrow(new GameError(M.cannotBuildThere));
    expect(() => placeAt(rig, "smelter", 72, 59)).toThrow(new GameError(M.cannotBuildThere));
    // one tile over, nothing touches: it goes
    placeAt(rig, "crafter-1", 73, 58);
    expect(buildingAt(rig.world, 73, 58)?.kind).toBe("crafter-1");
  });

  it("refuses a crafter that reaches into the pit (63 to 65 on both axes)", () => {
    const rig = placer();
    rig.place(0, 60.5, 62.5);
    expect(() => placeAt(rig, "crafter-1", 61, 63)).toThrow(new GameError(M.cannotBuildThere));
  });

  it("refuses a machine of which one tile is out of reach (6 tiles)", () => {
    const rig = placer();
    rig.place(0, 66.5, 58.5);
    // origin 68: the farthest tile centre is (70.5, 60.5), 4 and 2 tiles away: in reach.
    // origin 71: the farthest is (73.5, 58.5), 7 tiles away; only that one tile is out of reach.
    expect(() => placeAt(rig, "crafter-2", 71, 56)).toThrow(new GameError(M.tooFar));
    placeAt(rig, "crafter-1", 68, 58);
    expect(buildingAt(rig.world, 70, 60)?.kind).toBe("crafter-1");
  });

  it("refuses to put a blocking machine on a player", () => {
    const rig = placer();
    rig.place(0, 71.5, 59.5);
    expect(() => placeAt(rig, "crafter-1", 70, 58)).toThrow(new GameError(M.playerInTheWay));
  });

  it("removing gives the machine item back and frees all 9 tiles", () => {
    const rig = placer();
    placeAt(rig, "crafter-1", 70, 58);
    rig.act(0, { type: "remove", x: 72, y: 60 }); // the far corner tile
    expect(countItem(invOf(rig.world, "p0"), "crafter-1")).toBe(1);
    expect(rig.machineAt(70, 58)).toBeUndefined();
    for (const [x, y] of nine(70, 58)) expect(buildingAt(rig.world, x, y)).toBeUndefined();
  });
});
