/** Where the hook of a crane hangs and how a digger swings, by the clock and their dice. `works.ts` knows which ones there are. */
import { hash, unit } from "../map/num";
import type { Hook, Machine } from "./atwork";

/** How long one box takes, in seconds. */
export const CYCLE = 60;
/** The same for a tower crane, a digger, and the arm of the bucket wheel. */
export const [CRANE_ROUND, DIG_ROUND, SWEEP] = [90, 18, 270];
/** A roll from 0 to 1 for the work in a city. Nothing turns by it. Every question has a `k` of its own: 2 to 7, 20, 60, 300, 400, 500 on. */
export const turnBy = (seed: number, k: number) => unit(hash(seed, k, 3, 881));
export const boxDice = (seed: number, visit: number, way: number): number =>
  unit(hash(seed, visit, way, 886));

/** From 0 to 1, slow at both ends. */
const ease = (t: number, from: number, to: number) => {
  const p = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return p * p * (3 - 2 * p);
};
export const modulo = (t: number, round: number) => ((t % round) + round) % round;

/** How high the hook hangs over the ship, over a trailer, and on its way. */
const [ON_SHIP, ON_WHEELS, ON_WAY] = [9.5, 4, 22];
/** Metres from the crane to the middle of the ship. */
const SEA = 23;

/**
 * A ship crane does one box a minute. At second 33 it is at the trailer, and lets go or locks on; at
 * second 2 the same on the ship. It is empty one way and full the other.
 */
export function gantryHook(m: Machine, now: number): Hook {
  const at = now - m.phase;
  const t = modulo(at, CYCLE);
  const visit = Math.floor(at / CYCLE);
  const sea = ease(t, 42, 51) + 1 - ease(t, 12, 21);
  const out = SEA * Math.min(1, sea);
  const down =
    t < 12 || t > 51
      ? ON_WAY + (ON_SHIP - ON_WAY) * (t > 51 ? ease(t, 51, 59) : 1 - ease(t, 3, 12))
      : ON_WAY + (ON_WHEELS - ON_WAY) * (ease(t, 21, 31) - ease(t, 36, 43));
  // Nobody loads a ship with what it just brought: with an export box it is the other way round.
  const full = m.job === "export" ? t >= 35 || t < 2 : t >= 2 && t < 35;
  const way = m.job === "export" ? 1 : 0;
  const number = m.job === "export" && t < 2 ? visit - 1 : visit;
  return { turn: 0, out, high: down, load: full ? boxDice(m.seed, number, way) : null };
}

/** Seconds after a tractor stopped at which the yard crane lifts its box, and puts the next one on. */
export const STRIDER = { grab: 5, drop: 30 } as const;
/** Metres from the lane to the first row of the stack, and how high that is. */
const [ROW, TOP] = [9.4, 9];
export function striderHook(m: Machine, now: number): Hook {
  const at = now - m.phase;
  const t = modulo(at, CYCLE);
  const visit = Math.floor(at / CYCLE);
  const { grab, drop } = STRIDER;
  const two = m.job === "export";
  // Out to the stack with one box, and back with the other.
  const out = ROW * (ease(t, 10, 14) - (two ? ease(t, 22, 26) : ease(t, 24, 30)));
  const low = (from: number, to: number, z: number) =>
    (z - 13) * (ease(t, from - 4, from) - ease(t, to, to + 4));
  const high =
    13 + low(4, grab, ON_WHEELS) + low(17, 18, TOP) + (two ? low(drop - 1, drop, ON_WHEELS) : 0);
  let load: number | null = null;
  if (t >= grab && t < 18) load = boxDice(m.seed, visit, 0);
  else if (two && t >= 18 && t < drop) load = boxDice(m.seed, visit + 2, 1);
  return { turn: 0, out, high, load };
}

/** What a tower crane does: up from one heap, round, and down on the floor they build. */
export function craneHook(m: Machine, now: number): Hook {
  const roll = (k: number) => turnBy(m.seed, k + 400);
  const at = now + m.phase;
  const t = modulo(at, CRANE_ROUND);
  const visit = Math.floor(at / CRANE_ROUND);
  const from = m.dice * Math.PI * 2;
  const far = (roll(1) < 0.5 ? -1 : 1) * (1.2 + roll(2) * 1.4);
  const [r0, r1] = [16 + roll(3) * 18, 12 + roll(4) * 16];
  const over = ease(t, 16, 44) - ease(t, 60, 86);
  const [z0, z1] = [1.6, 3 + Math.floor(roll(5) * 4) * 3];
  const low = (a: number, b: number, z: number) =>
    (z - 30) * (ease(t, a - 9, a) - ease(t, b, b + 9));
  const high = 30 + low(91, 95, z0) + low(1, 6, z0) + low(52, 57, z1);
  const load = t >= 5 && t < 56 ? turnBy(m.seed, visit + 500) : null;
  return { turn: from + far * over, out: r0 + (r1 - r0) * over, high: Math.max(1.6, high), load };
}

/** The arm of a digger: how far its cab has turned, how far out the bucket is, how high, and full or not. */
export function digging(m: Machine, now: number) {
  const t = modulo(now + m.phase, DIG_ROUND);
  const side = m.dice < 0.5 ? -1 : 1;
  const turn = side * 1.7 * (ease(t, 6, 10) - ease(t, 13, 17.5));
  const dig = ease(t, 0, 3) - ease(t, 3.5, 6);
  const out = 5.2 - 1.4 * ease(t, 1, 5) + 1.4 * ease(t, 11, 14);
  const high = 2.3 - 2.1 * dig;
  return { turn, out, high, full: t > 4.5 && t < 11.5, falls: t > 10.8 && t < 12.6 };
}
