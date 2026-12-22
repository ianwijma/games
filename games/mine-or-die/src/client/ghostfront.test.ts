/**
 * Where the ghost of a building starts in front of the player, for every size: the near edge is
 * two tiles away on every side (3A finding: a 3 x 3 crafter facing -x or -y started one tile too close).
 */
import { describe, expect, it } from "vitest";
import { footprint } from "../factory";
import type { BuildingKind } from "../types";
import { frontOf } from "./builder";

// The player stands at (10.5, 10.5), so on tile (10, 10). Faces: 0 +x, 1 +y, 2 -x, 3 -y.
describe("the ghost's corner in front of the player", () => {
  it("a 3 x 3 crafter: the near edge is the tile two ahead, in all four directions", () => {
    // By hand. +x: tiles 12..14 across, 10..12 down. +y: 10..12 across, 12..14 down.
    // -x: the tile two behind is 8, so tiles 6..8 across, 10..12 down. -y: 10..12 across, 6..8 down.
    expect(frontOf("crafter-2", 10.5, 10.5, 0)).toEqual({ x: 12, y: 10 });
    expect(frontOf("crafter-2", 10.5, 10.5, 1)).toEqual({ x: 10, y: 12 });
    expect(frontOf("crafter-2", 10.5, 10.5, 2)).toEqual({ x: 6, y: 10 });
    expect(frontOf("crafter-2", 10.5, 10.5, 3)).toEqual({ x: 10, y: 6 });
  });

  it("a 3 x 3 never covers the player's own tile, also at x = 10.2", () => {
    for (const face of [0, 1, 2, 3] as const) {
      const at = frontOf("crafter-3", 10.2, 10.5, face);
      const tiles = footprint("crafter-3", at.x, at.y, 0);
      expect(tiles).toHaveLength(9);
      expect(tiles.some((t) => t.x === 10 && t.y === 10)).toBe(false);
    }
    // Facing -x the nearest column is x = 8: 10.2 is 1.7 tiles from its centre (8.5), not 0.7.
    const left = footprint("crafter-3", frontOf("crafter-3", 10.2, 10.5, 2).x, 10, 0);
    expect(Math.max(...left.map((t) => t.x))).toBe(8);
  });

  it("a mine (2 x 2) and a smelter keep their place, and a 1 x 1 stays on the tile two ahead", () => {
    const sized: BuildingKind[] = ["mine", "smelter"];
    for (const kind of sized) {
      expect(frontOf(kind, 10.5, 10.5, 0)).toEqual({ x: 12, y: 10 });
      expect(frontOf(kind, 10.5, 10.5, 1)).toEqual({ x: 10, y: 12 });
      expect(frontOf(kind, 10.5, 10.5, 2)).toEqual({ x: 7, y: 10 });
      expect(frontOf(kind, 10.5, 10.5, 3)).toEqual({ x: 10, y: 7 });
    }
    for (const kind of ["chest", "belt"] as const) {
      expect(frontOf(kind, 10.5, 10.5, 0)).toEqual({ x: 12, y: 10 });
      expect(frontOf(kind, 10.5, 10.5, 1)).toEqual({ x: 10, y: 12 });
      expect(frontOf(kind, 10.5, 10.5, 2)).toEqual({ x: 8, y: 10 });
      expect(frontOf(kind, 10.5, 10.5, 3)).toEqual({ x: 10, y: 8 });
    }
  });
});
