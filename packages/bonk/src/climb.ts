/**
 * Let them come: they climb out slowly, all at once, and the higher somebody is the more a bonk is worth. Who gets out costs a
 * heart. So you see everything, and the question is who first, and how long you dare to wait. There is no clock: it goes faster
 * until you cannot keep up.
 */
import { createDice, type Dice } from "./dice";
import {
  appear,
  bonk,
  type Head,
  HOLES,
  ouch,
  type Pace,
  type Round,
  type Who,
  whiff,
} from "./round";

/** From these heights on a bonk is worth more: the head, the shoulders, and nearly out. */
export const BANDS = [
  { from: 0, worth: 10 },
  { from: 0.4, worth: 20 },
  { from: 0.68, worth: 50 },
  { from: 0.88, worth: 100 },
] as const;
/** So much do all others slip down when somebody is hit at the last moment. */
const SHOCK = 0.3;
/** After somebody got out, everybody falls back this deep: a moment to breathe. */
const BREATH = 0.2;
export const CURE = 100;
const NURSE_COSTS = 100;
export const HEARTS = 3;

export interface Climb {
  readonly way: "climb";
  readonly dice: Dice;
  /** When the next one comes, and how many came. */
  next: number;
  came: number;
}

/** Seconds to climb out and seconds between two of them, at the start and after `HARDEST` seconds. */
const PACE: Readonly<
  Record<Pace, { climbs: readonly [number, number]; every: readonly [number, number] }>
> = {
  calm: { climbs: [4.4, 1.6], every: [1.2, 0.46] },
  normal: { climbs: [3.4, 1.2], every: [0.95, 0.36] },
  wild: { climbs: [2.6, 0.95], every: [0.74, 0.29] },
};
const HARDEST = 60;
/** After that it still gets faster, only slower than before. */
const hard = (time: number) => {
  const k = time / HARDEST;
  return k < 1 ? 1 - (1 - k) ** 1.5 : 1 + (k - 1) * 0.4;
};
const between = ([from, to]: readonly [number, number], k: number) => from * (to / from) ** k;

export function climbPlan(seed: number, _: Pace): Climb {
  return { way: "climb", dice: createDice(seed), next: 0.5, came: 0 };
}

/** While the chief is out with his whistle, everybody climbs faster. */
export const whistles = (round: Round) =>
  round.heads.some((head) => head?.who === "chief" && head.up > 0.25);

export function climbStep(round: Round, plan: Climb, dt: number) {
  const { time, heads, pace } = round;
  const k = hard(time);
  if (time >= plan.next) {
    const { dice } = plan;
    const [roll, speed, spot, wait] = [dice.next(), dice.next(), dice.next(), dice.next()];
    const free = Array.from({ length: HOLES }, (_, hole) => hole).filter(
      (hole) => !heads[hole] && (round.rest[hole] as number) <= time,
    );
    const hole = free[Math.floor(spot * free.length)];
    if (hole !== undefined) {
      const has = (who: Who) => heads.some((head) => head?.who === who);
      const who: Who =
        plan.came > 5 && roll < 0.11 && !has("chief")
          ? "chief"
          : plan.came > 3 && roll > 0.88 && !has("nurse")
            ? "nurse"
            : plan.came > 9 && roll > 0.7 && roll < 0.88
              ? "riot"
              : "cop";
      const own =
        who === "nurse" ? 1.15 : who === "riot" ? 0.8 : who === "chief" ? 0.7 : 0.8 + speed * 0.5;
      appear(round, hole, who, { speed: own / between(PACE[pace].climbs, k) });
      plan.came++;
    }
    plan.next = time + between(PACE[pace].every, k) * (0.7 + wait * 0.6);
  }
  const faster = whistles(round) ? 1.45 : 1;
  for (const [hole, head] of heads.entries()) {
    if (!head) continue;
    head.up += head.speed * dt * (head.who === "chief" ? 1 : faster);
    if (head.up < 1) continue;
    heads[hole] = null;
    round.rest[hole] = time + 0.6;
    if (head.who === "nurse") {
      const heart = round.hearts < HEARTS;
      if (heart) round.hearts++;
      round.points += CURE;
      round.told.push({ what: "cured", hole, id: head.id, points: CURE, heart });
      continue;
    }
    round.hearts--;
    round.let++;
    round.chain = 0;
    round.told.push({ what: "out", hole, who: head.who, id: head.id });
    if (round.hearts <= 0) {
      round.over = true;
      round.told.push({ what: "over" });
      return;
    }
    for (const other of heads) if (other) other.up = Math.min(other.up, BREATH);
    plan.next = Math.max(plan.next, time + 1.2);
  }
}

export const bandOf = (up: number): 0 | 1 | 2 | 3 => {
  const above = BANDS.filter(({ from }) => up >= from).length;
  return Math.max(0, above - 1) as 0 | 1 | 2 | 3;
};

const slip = (head: Head, much: number) => {
  head.up = Math.max(0.04, head.up - much);
};

export function climbHit(round: Round, hole: number) {
  const head = round.heads[hole];
  if (!head) return whiff(round, hole);
  if (head.who === "nurse") return ouch(round, hole, NURSE_COSTS);
  const grade = bandOf(head.up);
  if (head.helmet) {
    head.helmet = false;
    const points = BANDS[grade].worth / 2;
    round.points += points;
    round.told.push({ what: "helmet", hole, id: head.id, up: head.up, points });
    slip(head, 0.35);
    return;
  }
  // A row counts for nothing here: only how long you dared to wait.
  bonk(round, hole, BANDS[grade].worth * (head.who === "chief" ? 2 : 1), grade, { times: 1 });
  if (grade < 3) return;
  for (const other of round.heads) if (other && other.who !== "nurse") slip(other, SHOCK);
  round.told.push({ what: "shock", hole });
}
