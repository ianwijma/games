/**
 * What a save keeps of the paths that somebody cut on a land: the same small maps that go to the pages, piece by piece. What is gone there, such
 * as a broken lamp, is in the list of the save with all that is gone in the city: after a load each finds its own place again.
 *
 * A world in which nobody cut anything has nothing of this in its save. Overnight paths grow shut, as the city is repaired: then there is a
 * new town, and that one has none.
 */
import type { Paths } from "../play/paths";
import { list, num, text } from "./checks";
import { FAR } from "./wire/checks";
import { packDots, readDots } from "./wire/dots";

/** One piece of a land, and the dots that are cut in it: see `wire/dots.ts`. */
export type SavedPath = readonly [land: string, i: number, j: number, dots: string];

/**
 * So many letters of paths in a save at most, and that is about 30 km. All of a save has to fit in 48,000, and packed this is never more than
 * it is here. Where somebody cut longest ago is grown shut after a load.
 */
const MOST = 24_000;
/** Letters of the other three, and what stands around them. */
const ROUND = 40;

export function savedPaths(paths: Paths): SavedPath[] {
  const all = [...paths.patches()].filter(({ dots }) => dots.length > 0);
  const out: SavedPath[] = [];
  let left = MOST;
  for (const { land, i, j, dots } of all.sort((a, b) => b.last - a.last)) {
    const own = packDots(dots);
    left -= own.length + ROUND;
    if (left < 0) break;
    out.push([land, i, j, own]);
  }
  // What was cut first comes first again, so the next save leaves out the same ones.
  return out.reverse();
}

const whole = (v: unknown): number => {
  const n = num(v, FAR);
  if (!Number.isInteger(n)) throw new Error("not a piece");
  return n;
};
/** Throws when it is not what `savedPaths` makes. */
export const readPaths = (raw: unknown): SavedPath[] =>
  list(raw, MOST / ROUND, (one) => {
    if (!Array.isArray(one)) throw new Error("not a piece");
    const dots = text(one[3], 1000);
    readDots(dots);
    return [text(one[0], 64), whole(one[1]), whole(one[2]), dots];
  });

export function cutsAgain(paths: Paths, saved: readonly SavedPath[]) {
  for (const [land, i, j, dots] of saved) paths.grow(land, i, j, readDots(dots));
}
