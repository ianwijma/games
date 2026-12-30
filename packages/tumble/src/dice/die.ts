/** A die: its size, which number is on which side, and how a drawn number gets on top. Pure. */
import { about, alike, type Quat, type Three, times, unit, ups } from "../turn";

/** A die of a casino is 19 mm, and its edges are nearly sharp. */
export const DIE = { size: 1.9, round: 0.12, weight: 8.2, grip: 0.25, bounce: 0.4 } as const;

/**
 * The eyes on its sides +x, -x, +y, -y, +z and -z. Two sides across are seven together, and 1, 2 and 3 go round
 * their corner to the left, as on every western die.
 */
export const EYES = [1, 6, 2, 5, 3, 4] as const;

/** The side on top, by its place in `EYES`, and how straight it lies: 1 is flat. */
function highest(q: Quat): [side: number, flat: number] {
  const up = ups(q);
  let k: 0 | 1 | 2 = Math.abs(up[1]) > Math.abs(up[0]) ? 1 : 0;
  if (Math.abs(up[2]) > Math.abs(up[k])) k = 2;
  return [k * 2 + (up[k] < 0 ? 1 : 0), Math.abs(up[k])];
}
/** The eyes on top of a die with this turn. */
export const topOf = (q: Quat): number => EYES[highest(q)[0]] as number;
/** Does it lie flat? One that leans on something has no side on top. */
export const isFlat = (q: Quat): boolean => highest(q)[1] > 0.9995;

/** All 24 ways in which a cube fits in itself. */
const FITS: readonly Quat[] = (() => {
  const found: Quat[] = [[0, 0, 0, 1]];
  const quarters = [about([1, 0, 0], Math.PI / 2), about([0, 1, 0], Math.PI / 2)];
  for (let k = 0; k < found.length; k++) {
    for (const q of quarters) {
      const next = unit(times(found[k] as Quat, q));
      if (!found.some((f) => alike(f, next) > 0.999)) found.push(next);
    }
  }
  return found;
})();

/**
 * How the eyes have to sit on a die so that `eyes` is on top in the end. The die moves exactly as it did: a cube
 * is the same on all sides, so only its numbers go to other ones. Four ways do that. This gives the one in which
 * a die that is turned as `body` looks the most like `looks`. Without `eyes` any of the 24 will do.
 */
export function numbered(body: Quat, end: Quat, eyes: number | null, looks: Quat): Quat {
  let [best, most] = [FITS[0] as Quat, -1];
  for (const one of FITS) {
    if (eyes !== null && topOf(times(end, one)) !== eyes) continue;
    const same = alike(times(body, one), looks);
    if (same > most) [best, most] = [one, same];
  }
  return best;
}

/** A die that lies flat with these eyes on top, turned so far about the line straight up. */
export function lying(eyes: number, at: Three, around: number): { at: Three; turn: Quat } {
  const flat = FITS.find((q) => topOf(q) === eyes) ?? (FITS[0] as Quat);
  return { at, turn: times(about([0, 1, 0], around), flat) };
}
