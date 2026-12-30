/**
 * On the beat: they come up on the music, and every bonk plays the next note of the tune. Hit nobody and there is no tune.
 * The time of the round is the time of the music as you hear it: whoever runs it gives that to `step`.
 */
import { appear, bonk, ouch, type Pace, type Round, smooth, whiff } from "./round";
import { BEATS, notesOf, TUNE, type Tune } from "./tune";

/** So many beats before his note he looks over the edge, and one before it he is halfway. */
const LOOKS = 2;
/** So far beside the beat, in seconds, and it is still perfect, or good. After that he only goes down. */
export const PERFECT = 0.06;
export const GOOD = 0.12;
/** Later than this he is gone. */
const LATE = 0.17;
const TOP = 0.62;
const WORTH = [10, 20, 30] as const;
const NURSE_COSTS = 50;

export const BPM: Readonly<Record<Pace, number>> = { calm: 92, normal: 112, wild: 136 };
/** Four ticks before the tune begins. */
export const COUNT_IN = 4;

interface Due {
  hole: number;
  who: "cop" | "chief" | "nurse";
  /** When he has to be hit, and when he looks out. In seconds. */
  at: number;
  from: number;
}
export interface Beat {
  readonly way: "beat";
  readonly tune: Tune;
  /** Seconds in a beat. */
  readonly beat: number;
  readonly dues: readonly Due[];
  readonly ends: number;
  next: number;
}

export function beatPlan(pace: Pace, tune: Tune = TUNE): Beat {
  const beat = 60 / BPM[pace];
  const last = new Map<number, number>();
  const dues = notesOf(tune).map(({ hole, at: when, who }): Due => {
    const at = (COUNT_IN + when) * beat;
    // The same hole again: he can only come back when the one before is down.
    const from = Math.max(at - LOOKS * beat, (last.get(hole) ?? -9) + 0.3);
    last.set(hole, at);
    return { hole, who, at, from };
  });
  const ends = (COUNT_IN + tune.bars.length * BEATS) * beat + 0.4;
  return {
    ...{ way: "beat", tune, beat, ends, next: 0 },
    dues: dues.sort((a, b) => a.from - b.from),
  };
}

export function beatStep(round: Round, plan: Beat) {
  const { time, heads } = round;
  const { beat, dues } = plan;
  for (let due = dues[plan.next]; due && due.from <= time; due = dues[plan.next]) {
    if (heads[due.hole]) break;
    appear(round, due.hole, due.who, { until: due.at });
    plan.next++;
  }
  for (const [hole, head] of heads.entries()) {
    if (!head) continue;
    const to = head.until - time;
    // He looks over the edge, ducks a bit on the beat before, and then jumps up exactly on his own.
    const looks = 0.2 * smooth(head.age / 0.12) + 0.12 * smooth(1 - (to - beat * 0.8) / 0.1);
    const jumps = smooth(1 - (to - 0.01) / 0.09);
    head.up = (looks + (TOP - looks) * jumps) * (1 - smooth((-to - LATE + 0.06) / 0.1));
    if (to > -LATE) continue;
    heads[hole] = null;
    if (head.who !== "nurse") {
      round.let++;
      round.chain = 0;
    }
    round.told.push({ what: "gone", hole, who: head.who, id: head.id });
  }
  if (time >= plan.ends) {
    round.over = true;
    round.told.push({ what: "over" });
  }
}

export function beatHit(round: Round, _: Beat, hole: number) {
  const head = round.heads[hole];
  if (!head) return whiff(round, hole);
  if (head.who === "nurse") return ouch(round, hole, NURSE_COSTS);
  const off = round.time - head.until;
  const far = Math.abs(off);
  const grade = far <= PERFECT ? 2 : far <= GOOD ? 1 : 0;
  // Far too early is no part of a row.
  if (grade === 0) round.chain = -1;
  bonk(round, hole, WORTH[grade] * (head.who === "chief" ? 2 : 1), grade, { off });
}
