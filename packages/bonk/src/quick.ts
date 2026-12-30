/**
 * Quick hands: half a minute, and it gets faster. Not one after the other as a machine from long ago, but in little scenes: two
 * at once for two thumbs, a whole row, a nurse between two policemen. Who comes when follows from the seed alone, so everybody
 * can get the same round.
 */
import { createDice } from "./dice";
import { appear, bonk, HOLES, ouch, type Pace, type Round, smooth, type Who, whiff } from "./round";

/** Seconds that it takes. */
export const QUICK = 30;
/** How far out of the hole they come. */
const TOP = 0.56;
/** Seconds to come up and to go down again. */
const [RISES, DUCKS] = [0.1, 0.12];
/** A tenth of a second too late is in time. */
const KIND = 0.1;
/** Hit within this after he came up, and it is worth more. */
const AT_ONCE = 0.5;
const WORTH: Readonly<Record<Who, number>> = { cop: 10, riot: 20, chief: 30, nurse: 0 };
export const NURSE_COSTS = 50;

export interface Pop {
  hole: number;
  who: Who;
  from: number;
  /** He goes down again. */
  to: number;
}
export interface Quick {
  readonly way: "quick";
  readonly pops: readonly Pop[];
  next: number;
}

/** Seconds between two scenes and how long somebody stays: at the start, and at the end. */
const PACE: Readonly<Record<Pace, readonly [every: [number, number], stays: [number, number]]>> = {
  calm: [
    [1.05, 0.7],
    [1.5, 0.95],
  ],
  normal: [
    [0.78, 0.42],
    [1.1, 0.6],
  ],
  wild: [
    [0.58, 0.32],
    [0.9, 0.48],
  ],
};

/** Holes that a scene can use: three beside each other, from left to right or from front to back. */
const ROWS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;
/** For two thumbs: one on the left, one on the right. */
const PAIRS = [
  [0, 2],
  [3, 5],
  [6, 8],
  [0, 5],
  [3, 2],
  [3, 8],
  [6, 5],
] as const;

export function quickPlan(seed: number, pace: Pace): Quick {
  const dice = createDice(seed);
  const [[slow, fast], [long, short]] = PACE[pace];
  const pops: Pop[] = [];
  const free = (hole: number, from: number) =>
    !pops.some((p) => p.hole === hole && p.to + DUCKS + 0.5 > from);
  const put = (hole: number, who: Who, from: number, stays: number) => {
    if (from + stays > QUICK - 0.1 || !free(hole, from)) return;
    // A helmet takes two bonks, and gold is gone sooner.
    const lasts =
      stays * (who === "riot" ? 1.45 : who === "chief" ? 0.8 : who === "nurse" ? 1.2 : 1);
    pops.push({ hole, who, from, to: from + lasts });
  };
  const single = (from: number, stays: number, part: number) => {
    const roll = dice.next();
    const who: Who =
      roll < 0.09
        ? "chief"
        : part > 0.12 && roll < 0.26
          ? "nurse"
          : part > 0.25 && roll < 0.42
            ? "riot"
            : "cop";
    const holes = Array.from({ length: HOLES }, (_, k) => k).filter((k) => free(k, from));
    put(dice.pick(holes) ?? 0, who, from, stays);
  };
  for (let t = 0.5; t < QUICK - 0.6; ) {
    const part = t / QUICK;
    const every = slow + (fast - slow) * part;
    const stays = long + (short - long) * part;
    const roll = dice.next();
    let wait = every * (0.8 + dice.next() * 0.4);
    if (part > 0.15 && roll < 0.2) {
      // Two at once.
      for (const hole of dice.pick(PAIRS) ?? []) put(hole, "cop", t, stays * 1.1);
      wait *= 1.35;
    } else if (part > 0.3 && roll < 0.33) {
      // A row, one after the other, like a stick along a fence.
      const row = [...(dice.pick(ROWS) ?? [])];
      if (dice.next() < 0.5) row.reverse();
      for (const [k, hole] of row.entries()) put(hole, "cop", t + k * 0.13, stays);
      wait *= 1.75;
    } else if (part > 0.4 && roll < 0.42) {
      // The nurse in the middle of two of them.
      const row = dice.pick(ROWS) ?? ROWS[0];
      for (const [k, hole] of row.entries()) put(hole, k === 1 ? "nurse" : "cop", t, stays * 1.2);
      wait *= 1.6;
    } else {
      single(t, stays, part);
    }
    t += wait;
  }
  return { way: "quick", pops: pops.sort((a, b) => a.from - b.from), next: 0 };
}

export function quickStep(round: Round, plan: Quick) {
  const { time, heads } = round;
  for (let pop = plan.pops[plan.next]; pop && pop.from <= time; pop = plan.pops[++plan.next]) {
    appear(round, pop.hole, pop.who, { until: pop.to });
  }
  for (const [hole, head] of heads.entries()) {
    if (!head) continue;
    head.up = TOP * smooth(head.age / RISES) * (1 - smooth((time - head.until) / DUCKS));
    if (time < head.until + DUCKS) continue;
    heads[hole] = null;
    if (head.who !== "nurse") round.let++;
    round.told.push({ what: "gone", hole, who: head.who, id: head.id });
  }
  if (time >= QUICK) {
    round.over = true;
    round.told.push({ what: "over" });
  }
}

export function quickHit(round: Round, _: Quick, hole: number) {
  const head = round.heads[hole];
  if (!head || round.time > head.until + KIND) return whiff(round, hole);
  if (head.who === "nurse") return ouch(round, hole, NURSE_COSTS);
  if (head.helmet) {
    head.helmet = false;
    // Time for the second one, also when the first was late.
    head.until = Math.max(head.until, round.time + 0.45);
    round.points += 5;
    round.told.push({ what: "helmet", hole, id: head.id, up: head.up, points: 5 });
    return;
  }
  const quick = head.age < AT_ONCE;
  bonk(round, hole, WORTH[head.who] + (quick ? 5 : 0), quick ? 1 : 0);
}

/** The most that anybody can have: every bonk at once, and never a miss. */
export function quickMost(seed: number, pace: Pace): number {
  let [chain, points] = [0, 0];
  for (const { who } of quickPlan(seed, pace).pops) {
    if (who === "nurse") continue;
    chain++;
    points +=
      (WORTH[who] + 5) * (1 + Math.min(4, Math.floor(chain / 6))) + (who === "riot" ? 5 : 0);
  }
  return points;
}
