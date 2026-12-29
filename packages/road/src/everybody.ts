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
    const near = drive.traffic.filter(
      (v) => Math.abs(v.at - drive.u) <= (KINDS[v.kind].long + MINE.long) / 2,
    );
    const next = new Map<string, One>();
    for (const one of all) {
      for (const by of k % looks === 0 && one.waits <= 0 ? [0, -1, 1] : [0]) {
        const lane = one.lane + by;
        if (lane < 0 || lane >= LANES) continue;
        let vx = one.vx + (PULL * PULL * (laneX(lane) - one.x) - 2 * PULL * one.vx) * STEP;
        vx = Math.max(-ASIDE, Math.min(ASIDE, vx));
        const x = one.x + vx * STEP;
        const hit = near.some(
          (v) => Math.abs(v.x - x) < (KINDS[v.kind].wide + MINE.wide) / 2 - KIND_HEART,
        );
        if (hit) continue;
        const waits = by === 0 ? Math.max(0, one.waits - 1) : rests;
        const key = `${lane} ${Math.round(x * 10)} ${Math.round(vx / 2)} ${Math.ceil(waits / looks)}`;
        if (!next.has(key)) next.set(key, { lane, x, vx, waits });
      }
    }
    all = [...next.values()];
    if (all.length === 0) return drive.time;
  }
  return seconds;
}
