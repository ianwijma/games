/**
 * In which order the dice come to light when the dome goes up, and how far it goes for each of them. It turns around
 * its back edge, so eyes come in from the front, and the die in front is seen first. The dish is turned so that they
 * come one by one. Pure.
 */
import { DIE } from "../dice/die";
import type { Three } from "../turn";

/** Half the width of the dome at its foot, on the outside. */
export const RIM = 5.95;
/** All the way up, in radians. */
export const OPEN = 1.36;

/** Can the eye see this point, with the dome so far open? Not when the way to it goes through the dome. */
export function sees(eye: Three, point: Three, angle: number): boolean {
  const [s, c] = [Math.sin(angle), Math.cos(angle)];
  /** How far above the opening. That is a plane through the back edge, which rises to the front. */
  const above = ([, y, z]: Three) => y * c - (z + RIM) * s;
  const [e, p] = [above(eye), above(point)];
  if (e <= 0) return true;
  if (p >= 0) return false;
  const part = e / (e - p);
  const [x, y, z] = [0, 1, 2].map((i) => {
    const from = eye[i] as number;
    return from + ((point[i] as number) - from) * part;
  }) as [number, number, number];
  const along = y * s + (z + RIM) * c;
  return Math.hypot(x, along - RIM) >= RIM;
}
/** Points around the top of a die that lies here. */
const ring = ([x, , z]: Three, far: number): Three[] =>
  Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4;
    return [x + Math.cos(a) * far, DIE.size, z + Math.sin(a) * far];
  });
/** The smallest angle at which this is true, from closed to open. */
function first(test: (angle: number) => boolean): number {
  let [lo, hi] = [0, OPEN];
  if (!test(hi)) return OPEN;
  for (let k = 0; k < 12; k++) {
    const middle = (lo + hi) / 2;
    if (test(middle)) hi = middle;
    else lo = middle;
  }
  return hi;
}

export interface Plan {
  /** So far the dish turns, in radians. */
  turn: number;
  /** Which die comes to light first, second and last. */
  order: number[];
  /** Where the dome stops for each of them. The last one is all the way up. */
  stops: number[];
}
export const turnedAt = ([x, y, z]: Three, turn: number): Three => {
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  return [x * c + z * s, y, z * c - x * s];
};
/** `stays`: the dish may not turn any more, because somebody has seen them already. */
export function planOf(places: readonly Three[], eye: Three, stays = false): Plan {
  let best: Plan = { turn: 0, order: [], stops: [] };
  let most = -Infinity;
  const steps = stays ? 0 : 24;
  for (let k = -steps; k <= steps; k++) {
    const turn = (k / 24) * Math.PI;
    const all = places.map((p, n) => {
      const at = turnedAt(p, turn);
      return {
        n,
        whole: first((a) => ring(at, 1.12).every((q) => sees(eye, q, a))),
        bit: first((a) => ring(at, 0.8).some((q) => sees(eye, q, a))),
      };
    });
    all.sort((a, b) => a.whole - b.whole);
    const gaps = all.slice(1).map((one, i) => one.bit - (all[i]?.whole ?? 0));
    // Turning less looks calmer, when it is as good.
    const good = Math.min(0.2, ...gaps) - Math.abs(turn) * 0.004;
    if (good <= most) continue;
    most = good;
    const stops = all.map(({ whole }, i) => {
      const next = all[i + 1];
      if (!next) return OPEN;
      return Math.max(whole + 0.015, Math.min(whole + 0.09, (whole + next.bit) / 2));
    });
    best = { turn, order: all.map((one) => one.n), stops };
  }
  return best;
}
