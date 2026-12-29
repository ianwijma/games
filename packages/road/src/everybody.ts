/**
 * Everybody who could drive a road, all at once: each of them taps left, taps right or does nothing, some
 * times a second. As long as one of them has touched nothing, there is a way through. Only for tests and
 * for measuring: a driver by the computer (`bot.ts`) can miss a way that is there.
 */
import { KINDS, LANES, laneX } from "./course";
import { ASIDE, type Drive, KIND_HEART, MINE, PULL, STEP, step } from "./drive";

interface One {
  lane: number;
  x: number;
  vx: number;
  /** Steps until they may tap again. */
  waits: number;
}

// Of their own: in a test every use of something imported is a detour, and this goes round millions of times.
const [PULLS, MOST, TIME] = [PULL, ASIDE, STEP];
const MIDDLES = Array.from({ length: LANES }, (_, lane) => laneX(lane));

/**
 * How long somebody can go on without a scratch, up to `seconds`. `looks`: steps between two moments in
 * which they can choose. `rests`: steps that a finger needs between two taps. `rush`: speed on top.
 */
export function lasts(drive: Drive, seconds: number, looks = 3, rests = 12, rush = 0): number {
  let all: One[] = [{ lane: 1, x: laneX(1), vx: 0, waits: 0 }];
  for (let k = 0; drive.time < seconds; k++) {
    // The road without anybody on it: far aside nothing is ever touched.
    drive.x = 1e4;
    drive.vx = 0;
    drive.rush = rush;
    step(drive);
    /** What is beside them now: where its middle is, and how close to that somebody touches it. */
    const near: { x: number; half: number }[] = [];
    for (const v of drive.traffic) {
      const { long, wide } = KINDS[v.kind];
      if (Math.abs(v.at - drive.u) > (long + MINE.long) / 2) continue;
      near.push({ x: v.x, half: (wide + MINE.wide) / 2 - KIND_HEART });
    }
    if (k % looks === 0) all = choose(all, looks, rests);
    all = all.filter((one) => goesOn(one, near));
    if (all.length === 0) return drive.time;
  }
  return seconds;
}

/** One step, as the car of the game does it. False: they touched something. */
function goesOn(one: One, near: readonly { x: number; half: number }[]): boolean {
  const to = MIDDLES[one.lane] as number;
  const vx = one.vx + (PULLS * PULLS * (to - one.x) - 2 * PULLS * one.vx) * TIME;
  one.vx = Math.max(-MOST, Math.min(MOST, vx));
  one.x += one.vx * TIME;
  one.waits--;
  for (const v of near) if (Math.abs(v.x - one.x) < v.half) return false;
  return true;
}

/** Each of them does nothing, taps left or taps right. Those who are at the same place count as one. */
function choose(all: readonly One[], looks: number, rests: number): One[] {
  const next = new Map<number, One>();
  for (const { lane: from, x, vx, waits: left } of all) {
    for (let by = -1; by <= 1; by++) {
      const lane = from + by;
      if ((by !== 0 && left > 0) || lane < 0 || lane >= MIDDLES.length) continue;
      const waits = by === 0 ? Math.max(0, left) : rests;
      // Ten centimetres, two metres a second, and one look: closer than that is the same.
      const place = (lane * 200 + Math.round(x * 10) + 100) * 40 + Math.round(vx / 2) + 20;
      const key = place * 100 + Math.ceil(waits / looks);
      if (!next.has(key)) next.set(key, { lane, x, vx, waits });
    }
  }
  return [...next.values()];
}
