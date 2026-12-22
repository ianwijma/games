/**
 * Input and output carets (spec 1C, d212): which neighbouring tiles of a building take items in
 * (an orange caret pointing into the building) and give items out (a green caret pointing away).
 * Read from the same `KINDS` table and tile rules as the host, so the picture never disagrees with
 * what the rules do. Pure; the renderer draws them (`marks.ts`).
 */
import { inTile, KINDS, outputTile, outTile, type Side, sideRot } from "../kinds";
import type { Building, Rot } from "../types";

/** One caret: on the tile (x, y), pointing along `dir`. */
export interface Caret {
  x: number;
  y: number;
  dir: Rot;
  role: "in" | "out";
}

/** The part of a building (or a ghost) the carets need. */
export type CaretSite = Pick<Building, "kind" | "x" | "y" | "rot">;

/** A belt takes from its sides too, but its picture teaches the one way in: the back. */
const BELT_IN: readonly Side[] = ["back"];

const opposite = (r: Rot): Rot => ((r + 2) % 4) as Rot;

/** The sides of a building that show an in caret (a lane piece lists one per lane). */
export const inSides = (kind: Building["kind"]): readonly Side[] =>
  kind === "belt" ? BELT_IN : KINDS[kind].ins;

/**
 * The tile in the middle of the side of a smelter or crafter that faces `side` (a direction, 0 = +x):
 * a 3 x 3 has one middle tile a side; a 2 x 2 uses the tile a mine's output would (spec 1B).
 */
function sideMiddle(b: CaretSite, side: Rot): { x: number; y: number } {
  if (KINDS[b.kind].size === 2) return outputTile({ x: b.x, y: b.y, rot: side });
  switch (side) {
    case 0:
      return { x: b.x + 3, y: b.y + 1 };
    case 1:
      return { x: b.x + 1, y: b.y + 3 };
    case 2:
      return { x: b.x - 1, y: b.y + 1 };
    default:
      return { x: b.x + 1, y: b.y - 1 };
  }
}

/**
 * The carets of one building: an `out` on each output tile, an `in` on each input tile. A smelter or
 * crafter takes items by an arm from any side, so it shows one `in` in the middle of each side and
 * no `out`: its items leave only by arm or by hand (d273).
 */
export function caretsOf(b: CaretSite): Caret[] {
  const out: Caret[] = [];
  if (KINDS[b.kind].works) {
    for (const side of [0, 1, 2, 3] as const) {
      const t = sideMiddle(b, side);
      out.push({ x: t.x, y: t.y, dir: opposite(side), role: "in" });
    }
    return out;
  }
  KINDS[b.kind].outs.forEach((side, port) => {
    const t = outTile(b, port);
    out.push({ x: t.x, y: t.y, dir: sideRot(b.rot, side), role: "out" });
  });
  inSides(b.kind).forEach((side, port) => {
    // A belt shows only its back, which is port 0 of its three, so the index fits `inTile`.
    const t = inTile(b, port);
    out.push({ x: t.x, y: t.y, dir: opposite(sideRot(b.rot, side)), role: "in" });
  });
  return out;
}

/** A ghost the carets need: where it is, and whether it is a live one (not a belt waiting for a verdict). */
export interface CaretGhost extends CaretSite {
  ok: boolean | null;
}

/**
 * The carets of every ghost: each live ghost shows its own. A laid line of belts shows one in caret
 * behind its first belt and one out caret in front of its last (the belts in between feed each
 * other). Belts still waiting for the host's verdict (`ok` null) show none.
 */
export function ghostCarets(ghosts: readonly CaretGhost[]): Caret[] {
  const live = ghosts.filter((g) => g.ok !== null);
  const out: Caret[] = [];
  const belts = live.filter((g) => g.kind === "belt");
  for (const g of live) {
    if (g.kind === "belt" && belts.length > 1) continue;
    out.push(...caretsOf(g));
  }
  if (belts.length > 1) {
    const first = belts[0] as CaretGhost;
    const last = belts[belts.length - 1] as CaretGhost;
    out.push(...caretsOf(first).filter((c) => c.role === "in"));
    out.push(...caretsOf(last).filter((c) => c.role === "out"));
  }
  return out;
}
