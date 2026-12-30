/**
 * One go at the machine: nine holes, who looks out of them, and what a hammer does to them. Three ways to play share all of
 * this, and each has a file of its own for who comes when. Pure: a seed and the taps give the round.
 */
import { type Beat, beatHit, beatPlan, beatStep } from "./beat";
import { type Climb, climbHit, climbPlan, climbStep } from "./climb";
import { type Quick, quickHit, quickPlan, quickStep } from "./quick";

/** Three rows of three. 0 is at the bottom left, as on a block of numbers. */
export const HOLES = 9;
/** Seconds in one step. */
export const STEP = 1 / 120;

/** `cop`: one bonk. `riot`: his helmet has to go first. `chief`: a gold cap. `nurse`: leave her alone. */
export const WHO = ["cop", "riot", "chief", "nurse"] as const;
export type Who = (typeof WHO)[number];
/**
 * `quick`: half a minute, hit what comes up. `climb`: they climb out slowly, and the higher they are the more they are worth.
 * `beat`: they come up on the music.
 */
export const WAYS = ["quick", "climb", "beat"] as const;
export type Way = (typeof WAYS)[number];
export const PACES = ["calm", "normal", "wild"] as const;
export type Pace = (typeof PACES)[number];

export interface Head {
  /** Another number for everybody who comes up. */
  id: number;
  who: Who;
  /** How far out of the hole: 0 is not at all, 1 is all of him. */
  up: number;
  /** Seconds since he began. */
  age: number;
  /** The helmet is still on. */
  helmet: boolean;
  /** `quick`: how long he stays. `beat`: when he has to be hit. In seconds of the round. */
  until: number;
  /** `climb`: how much he climbs in a second. */
  speed: number;
}

/** What happened, for the picture and the sound. */
export type Told =
  | { what: "peek"; hole: number; who: Who; id: number }
  /** `grade`: 0 is ordinary, 3 could not be better. `off`: seconds beside the beat. */
  | {
      what: "bonk";
      hole: number;
      who: Who;
      id: number;
      up: number;
      grade: 0 | 1 | 2 | 3;
      points: number;
      off?: number;
    }
  /** The helmet flies, and he is still there. */
  | { what: "helmet"; hole: number; id: number; up: number; points: number }
  /** That was the nurse. */
  | { what: "ouch"; hole: number; id: number; up: number; points: number }
  /** Nobody was there. */
  | { what: "whiff"; hole: number }
  /** Gone again by himself. */
  | { what: "gone"; hole: number; who: Who; id: number }
  /** `climb`: he got out, and that costs a heart. */
  | { what: "out"; hole: number; who: Who; id: number }
  /** `climb`: the nurse got out, and that is good. */
  | { what: "cured"; hole: number; id: number; points: number; heart: boolean }
  /** `climb`: a bonk at the last moment makes all others slip. */
  | { what: "shock"; hole: number }
  | { what: "over" };

export interface Round {
  readonly way: Way;
  readonly pace: Pace;
  readonly seed: number;
  time: number;
  points: number;
  /** Bonks in a row, and the most of them. */
  chain: number;
  longest: number;
  heads: (Head | null)[];
  /** Until when a hole stays empty, because somebody still goes down in it. */
  rest: number[];
  /** `climb`: how many may still get out. */
  hearts: number;
  over: boolean;
  /** Of the last step, and of the taps since then. */
  told: Told[];
  bonks: number;
  whiffs: number;
  ouches: number;
  /** Everybody who was worth a bonk and is gone. */
  let: number;
  /** Bonks for each grade. */
  grades: [number, number, number, number];
  ids: number;
  plan: Quick | Climb | Beat;
}

/** A row of bonks counts for more, up to five times. */
export const timesOf = (chain: number): number => 1 + Math.min(4, Math.floor(chain / 6));

export function newRound(way: Way, seed: number, pace: Pace = "normal"): Round {
  return {
    ...{ way, pace, seed, time: 0, points: 0, chain: 0, longest: 0, hearts: 3, over: false },
    ...{ bonks: 0, whiffs: 0, ouches: 0, let: 0, grades: [0, 0, 0, 0], ids: 0, told: [] },
    heads: Array.from({ length: HOLES }, () => null),
    rest: Array.from({ length: HOLES }, () => 0),
    plan:
      way === "quick"
        ? quickPlan(seed, pace)
        : way === "climb"
          ? climbPlan(seed, pace)
          : beatPlan(pace),
  };
}

/** One step further. What it tells is in `told`, and so are the taps since the step before. */
export function step(round: Round, dt = STEP) {
  if (round.over) return;
  round.time += dt;
  for (const head of round.heads) if (head) head.age += dt;
  const { plan } = round;
  if (plan.way === "quick") quickStep(round, plan);
  else if (plan.way === "climb") climbStep(round, plan, dt);
  else beatStep(round, plan);
}

/** The hammer comes down on that hole. What you see is what you hit: it counts from the moment of the tap. */
export function hit(round: Round, hole: number) {
  if (round.over || hole < 0 || hole >= HOLES) return;
  const { plan } = round;
  if (plan.way === "quick") quickHit(round, plan, hole);
  else if (plan.way === "climb") climbHit(round, hole);
  else beatHit(round, plan, hole);
}

// ---------------------------------------------------------------- what the three share

/** How long a hole stays empty after a bonk: the head has to go down in it first. */
export const REST = 0.42;

export function appear(
  round: Round,
  hole: number,
  who: Who,
  more: Partial<Pick<Head, "until" | "speed">> = {},
) {
  const id = ++round.ids;
  round.heads[hole] = {
    ...{ id, who, up: 0, age: 0, helmet: who === "riot", until: 0, speed: 0 },
    ...more,
  };
  round.told.push({ what: "peek", hole, who, id });
}

export function bonk(
  round: Round,
  hole: number,
  worth: number,
  grade: 0 | 1 | 2 | 3,
  /** `off`: seconds beside the beat. `times`: what a row makes of it. */
  { off, times }: { off?: number; times?: number } = {},
) {
  const head = round.heads[hole];
  if (!head) return;
  round.chain++;
  round.longest = Math.max(round.longest, round.chain);
  round.bonks++;
  round.grades[grade]++;
  const points = worth * (times ?? timesOf(round.chain));
  round.points += points;
  round.heads[hole] = null;
  round.rest[hole] = round.time + REST;
  const { who, id, up } = head;
  const told = { what: "bonk", hole, who, id, up, grade, points } as const;
  round.told.push(off === undefined ? told : { ...told, off });
}

export function ouch(round: Round, hole: number, costs: number) {
  const head = round.heads[hole];
  if (!head) return;
  const points = -Math.min(round.points, costs);
  round.points += points;
  round.chain = 0;
  round.ouches++;
  round.heads[hole] = null;
  round.rest[hole] = round.time + REST;
  round.told.push({ what: "ouch", hole, id: head.id, up: head.up, points });
}

export function whiff(round: Round, hole: number) {
  round.chain = 0;
  round.whiffs++;
  round.told.push({ what: "whiff", hole });
}

/** Slow at both ends, from 0 to 1. */
export const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
