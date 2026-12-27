/**
 * Things that pop up out of nine holes, for half a minute: police heads under a soft hammer ("Bonk a Cop"), or tin cans before a
 * light gun ("Uncanny"). Some of them you should leave alone. The whole list follows from the seed that the owner's device threw,
 * so that one knows how much there was to get. Pure.
 */
import type { Rng } from "../map/index";

export const HOLES = 9;
/** Seconds that it takes. */
export const PLAYS = 30;
/** Seconds between two of them and how long each stays: at the start, and at the end. */
const [EVERY, STAYS] = [
  [0.62, 0.36],
  [1.3, 0.66],
] as const;

/** An ordinary one, one that is worth more, and one that costs you. */
export const POPS = ["one", "big", "not"] as const;
export type PopName = (typeof POPS)[number];
export const POINTS: Readonly<Record<PopName, number>> = { one: 10, big: 30, not: -25 };
/** How often: the rest is an ordinary one. */
const [BIG, NOT] = [0.1, 0.2] as const;

export interface Pop {
  hole: number;
  what: PopName;
  /** Seconds since the start. */
  from: number;
  to: number;
}
/** All of them, in the order in which they come. Never two in the same hole. */
export function popsOf(rng: Rng): Pop[] {
  const out: Pop[] = [];
  for (let t = 0.6; t < PLAYS - 0.5; ) {
    const part = t / PLAYS;
    const [every, stays] = [EVERY, STAYS].map(([a, b]) => a + (b - a) * part) as [number, number];
    const busy = new Set(out.filter((p) => p.to + 0.15 > t).map((p) => p.hole));
    const free = Array.from({ length: HOLES }, (_, k) => k).filter((k) => !busy.has(k));
    const hole = free[rng.int(free.length)];
    const roll = rng.next();
    const what = roll < BIG ? "big" : roll < BIG + NOT ? "not" : "one";
    // What is worth more is gone sooner.
    const lasts = stays * (what === "big" ? 0.8 : 1);
    if (hole !== undefined) out.push({ hole, what, from: t, to: Math.min(PLAYS, t + lasts) });
    t += every * (0.75 + rng.next() * 0.5);
  }
  return out;
}
/** What stands in that hole now. -1: nothing, or it was hit already. */
export const popAt = (
  pops: readonly Pop[],
  hit: ReadonlySet<number>,
  hole: number,
  time: number,
): number =>
  pops.findIndex((p, k) => p.hole === hole && p.from <= time && time < p.to && !hit.has(k));
/** All that there was to get. */
export const allOf = (pops: readonly Pop[]): number =>
  pops.reduce((sum, { what }) => sum + Math.max(0, POINTS[what]), 0);
