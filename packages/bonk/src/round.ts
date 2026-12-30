/**
 * One go at the machine: nine holes, who climbs out of them, and what a hammer does to them.
 *
 * They climb out slowly, all at once, and the higher somebody is the more a bonk is worth. Who gets out costs a heart. So you
 * see everything, and the question is who first, and how long you dare to wait. There is no clock: it goes faster until you
 * cannot keep up. Pure: a seed and the taps give the round.
 */
import { createDice, type Dice } from "./dice";

/** Three rows of three. 0 is at the bottom left, as on a block of numbers. */
export const HOLES = 9;
/** Seconds in one step. */
export const STEP = 1 / 120;
export const HEARTS = 3;

/** `cop`: one bonk. `riot`: his helmet has to go first. `chief`: a gold cap, worth twice. `nurse`: let her out. */
export const WHO = ["cop", "riot", "chief", "nurse"] as const;
export type Who = (typeof WHO)[number];
export type Grade = 0 | 1 | 2 | 3;

/** From these heights on a bonk is worth more: his head, his shoulders, and nearly out. */
export const BANDS = [
  { from: 0, worth: 10 },
  { from: 0.42, worth: 20 },
  { from: 0.66, worth: 50 },
  { from: 0.87, worth: 100 },
] as const;
export const bandOf = (up: number): Grade =>
  Math.max(0, BANDS.filter(({ from }) => up >= from).length - 1) as Grade;

/** So much do all others slip down when somebody is hit at the last moment. */
const SHOCK = 0.3;
/** After somebody got out, everybody falls back this deep: a moment to breathe. */
const BREATH = 0.2;
export const CURE = 50;
export const NURSE_COSTS = 100;
/** The nurse is there with her whole face at once, and for so long a hammer that was on its way does not count. */
const HER_FACE = 0.4;
export const HER_GRACE = 0.4;
/** The others look over the edge first. */
const LOOKS = 0.16;
/** Seconds in which they come that far. */
const POPS = 0.16;
/** How long a hole stays empty after a bonk: the head has to go down in it first. */
const REST = 0.42;

/** Hits that are worth 50 load the big one by one, and those worth 100 by two. This much, and it is ready. */
export const FULL = 8;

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
  /** How much he climbs in a second. */
  speed: number;
  /** He waits here until somebody hits him. Only in the lesson. */
  stops: number | null;
}

/** Somebody who was hit, by a hammer or by the big one. */
export interface Hit {
  hole: number;
  who: Who;
  id: number;
  up: number;
  /** 0 is ordinary, 3 could not be better. */
  grade: Grade;
  points: number;
}
/** What happened, for the picture and the sound. */
export type Told =
  | { what: "peek"; hole: number; who: Who; id: number }
  | ({ what: "bonk" } & Hit)
  /** The helmet flies, and he is still there. */
  | { what: "helmet"; hole: number; id: number; up: number; points: number }
  /** That was the nurse. */
  | { what: "ouch"; hole: number; id: number; up: number; points: number }
  /** Nobody was there. */
  | { what: "whiff"; hole: number }
  /** He got out, and that costs a heart. */
  | { what: "out"; hole: number; who: Who; id: number }
  /** The nurse got out, and that is good. */
  | { what: "cured"; hole: number; id: number; points: number; heart: boolean }
  /** A bonk at the last moment makes all others slip. */
  | { what: "shock"; hole: number }
  /** The big one is ready. */
  | { what: "full" }
  /** Everybody at once. */
  | { what: "slam"; hits: readonly Hit[]; points: number }
  /** It goes faster. */
  | { what: "wave"; wave: number }
  /** The lesson is over, and from now on it is real. */
  | { what: "begins" }
  | { what: "over" };

/** `cop`: wait until he is worth 100. `nurse`: let her out. */
export interface Lesson {
  about: "cop" | "nurse";
  /** How often he came. */
  tries: number;
  /** When the next one comes. */
  next: number;
}

export interface Round {
  readonly seed: number;
  time: number;
  /** When it became real: after the lesson. */
  begins: number;
  points: number;
  heads: (Head | null)[];
  /** Until when a hole stays empty. */
  rest: number[];
  hearts: number;
  /** How far the big one is loaded, up to `FULL`. */
  power: number;
  over: boolean;
  /** Of the last step, and of the taps since then. */
  told: Told[];
  /** Bonks since the last mistake. */
  row: number;
  bonks: number;
  whiffs: number;
  ouches: number;
  /** Everybody who got out and should not have. */
  out: number;
  cured: number;
  slams: number;
  /** Bonks for each grade. */
  grades: [number, number, number, number];
  ids: number;
  /** Goes up every 20 seconds, from 1. */
  wave: number;
  lesson: Lesson | null;
  readonly dice: Dice;
  /** When the next one comes, and how many came. */
  next: number;
  came: number;
}

export function newRound(seed: number, { lesson = false } = {}): Round {
  return {
    ...{ seed, time: 0, begins: 0, points: 0, hearts: HEARTS, power: 0, over: false, told: [] },
    ...{ row: 0, bonks: 0, whiffs: 0, ouches: 0, out: 0, cured: 0, slams: 0, grades: [0, 0, 0, 0] },
    ...{ ids: 0, wave: 1, dice: createDice(seed), next: 0.5, came: 0 },
    heads: Array.from({ length: HOLES }, () => null),
    rest: Array.from({ length: HOLES }, () => 0),
    lesson: lesson ? { about: "cop", tries: 0, next: 0.6 } : null,
  };
}

// ---------------------------------------------------------------- how hard it is

/** Seconds to climb out and seconds between two of them, at the start and after `HARDEST` seconds. */
const CLIMBS = [4.2, 1.15] as const;
const EVERY = [1.1, 0.4] as const;
/** The soonest that the next one comes, as a part of that. */
const SOONEST = 0.7;
const HARDEST = 60;
export const WAVE = 20;
/** After that it still gets faster, only slower than before. */
const hard = (time: number) => {
  const k = time / HARDEST;
  return k < 1 ? 1 - (1 - k) ** 1.5 : 1 + (k - 1) * 0.4;
};
const between = ([from, to]: readonly [number, number], k: number) => from * (to / from) ** k;
/** While the chief is out with his whistle, everybody climbs so much faster. */
const WHISTLE = 1.45;
export const whistles = (round: Round) =>
  round.heads.some((head) => head?.who === "chief" && head.up > 0.25);

function appear(round: Round, hole: number, who: Who, speed: number, stops: number | null = null) {
  const id = ++round.ids;
  round.heads[hole] = { ...{ id, who, up: 0, age: 0, helmet: who === "riot" }, speed, stops };
  round.told.push({ what: "peek", hole, who, id });
}

/** Who comes next, and where. The dice fall as often whatever happens on the machine, so a day has one round for everybody. */
function brings(round: Round, k: number) {
  const { dice, heads, time } = round;
  const [roll, speed, spot, wait] = [dice.next(), dice.next(), dice.next(), dice.next()];
  round.next = time + between(EVERY, k) * (SOONEST + wait * 0.6);
  const free = Array.from({ length: HOLES }, (_, hole) => hole).filter(
    (hole) => !heads[hole] && (round.rest[hole] as number) <= time,
  );
  const hole = free[Math.floor(spot * free.length)];
  if (hole === undefined) return;
  const has = (who: Who) => heads.some((head) => head?.who === who);
  const { came } = round;
  const who: Who =
    came > 11 && roll < 0.1 && !has("chief")
      ? "chief"
      : // She comes for who needs her, and only now and then for who does not.
        came > 4 && roll > (round.hearts < HEARTS ? 0.89 : 0.955) && !has("nurse")
        ? "nurse"
        : came > 8 && roll > 0.71 && roll < 0.89
          ? "riot"
          : "cop";
  const own =
    who === "nurse" ? 1.15 : who === "riot" ? 0.8 : who === "chief" ? 0.7 : 0.8 + speed * 0.5;
  appear(round, hole, who, own / between(CLIMBS, k));
  round.came++;
}

/**
 * More points than anybody can have after so many seconds: everybody comes as soon as he can, and is worth the most. For who has to
 * believe a score that comes from somewhere else.
 */
export function mostPoints(seconds: number): number {
  let [points, came] = [0, 0];
  for (let t = 0.5; t < seconds; t += between(EVERY, hard(t)) * SOONEST) {
    // First only ordinary ones come. A gold cap is worth twice, and a helmet is worth something too.
    points += came < 9 ? 100 : 200;
    came++;
  }
  return points;
}

// ---------------------------------------------------------------- a step

/** One step further. What it tells is in `told`, and so are the taps since the step before. */
export function step(round: Round, dt = STEP) {
  if (round.over) return;
  round.time += dt;
  if (round.lesson) teaches(round, round.lesson);
  else {
    const played = round.time - round.begins;
    if (round.time >= round.next) brings(round, hard(played));
    if (played >= round.wave * WAVE) round.told.push({ what: "wave", wave: ++round.wave });
  }
  climbs(round, dt);
}

function climbs(round: Round, dt: number) {
  const { heads, time } = round;
  const faster = whistles(round) ? WHISTLE : 1;
  for (const [hole, head] of heads.entries()) {
    if (!head) continue;
    head.age += dt;
    const looks = head.who === "nurse" ? HER_FACE : LOOKS;
    if (head.age < POPS) head.up = Math.max(head.up, looks * smooth(head.age / POPS));
    else head.up += head.speed * dt * (head.who === "chief" ? 1 : faster);
    if (head.stops !== null) head.up = Math.min(head.up, head.stops);
    if (head.up < 1) continue;
    heads[hole] = null;
    round.rest[hole] = time + 0.6;
    if (head.who === "nurse") {
      const heart = round.hearts < HEARTS;
      if (heart) round.hearts++;
      round.points += CURE;
      round.cured++;
      round.told.push({ what: "cured", hole, id: head.id, points: CURE, heart });
      continue;
    }
    round.hearts--;
    round.out++;
    round.row = 0;
    round.told.push({ what: "out", hole, who: head.who, id: head.id });
    if (round.hearts <= 0) {
      round.over = true;
      round.told.push({ what: "over" });
      return;
    }
    for (const other of heads) if (other) other.up = Math.min(other.up, BREATH);
    round.next = Math.max(round.next, time + 1.2);
  }
}

/** The first round of somebody: one policeman who waits for you, and then a nurse. */
function teaches(round: Round, lesson: Lesson) {
  const { time, heads } = round;
  if (heads.some(Boolean)) {
    lesson.next = time + 0.9;
    return;
  }
  if (time < lesson.next) return;
  if (lesson.about === "cop" && lesson.tries > 0 && (round.grades[3] > 0 || lesson.tries > 2)) {
    lesson.about = "nurse";
    lesson.tries = 0;
  }
  if (lesson.about === "cop") appear(round, 4, "cop", 0.3, 0.94);
  else if (lesson.tries === 0) appear(round, 4, "nurse", 0.3);
  else {
    round.lesson = null;
    round.begins = time;
    round.next = time + 0.5;
    round.told.push({ what: "begins" });
    return;
  }
  lesson.tries++;
}

// ---------------------------------------------------------------- the hammer

const worthOf = (head: Head, grade: Grade) => BANDS[grade].worth * (head.who === "chief" ? 2 : 1);
const slip = (head: Head, much: number) => {
  head.up = Math.max(LOOKS, head.up - much);
};
const gone = (round: Round, hole: number, rest = REST) => {
  round.heads[hole] = null;
  round.rest[hole] = round.time + rest;
};

/** The hammer comes down on that hole. What you see is what you hit: it counts from the moment of the tap. */
export function hit(round: Round, hole: number) {
  if (round.over || hole < 0 || hole >= HOLES) return;
  const head = round.heads[hole];
  // She was not there yet when you wanted to hit.
  if (!head || (head.who === "nurse" && head.age < HER_GRACE)) {
    round.row = 0;
    round.whiffs++;
    round.told.push({ what: "whiff", hole });
    return;
  }
  const { id, who, up } = head;
  if (who === "nurse") {
    const points = -Math.min(round.points, NURSE_COSTS);
    round.points += points;
    round.row = 0;
    round.ouches++;
    gone(round, hole);
    round.told.push({ what: "ouch", hole, id, up, points });
    return;
  }
  const grade = bandOf(up);
  if (head.helmet) {
    head.helmet = false;
    const points = BANDS[grade].worth / 2;
    round.points += points;
    round.told.push({ what: "helmet", hole, id, up, points });
    slip(head, 0.35);
    return;
  }
  const points = worthOf(head, grade);
  round.points += points;
  round.row++;
  round.bonks++;
  round.grades[grade]++;
  gone(round, hole);
  round.told.push({ what: "bonk", hole, who, id, up, grade, points });
  if (grade === 3) {
    for (const other of round.heads) if (other && other.who !== "nurse") slip(other, SHOCK);
    round.told.push({ what: "shock", hole });
  }
  if (grade < 2 || round.power === FULL || round.lesson) return;
  round.power = Math.min(FULL, round.power + grade - 1);
  if (round.power === FULL) round.told.push({ what: "full" });
}

/**
 * The big one: everybody who is out gets it at once, for what he is worth now, helmet or not. The nurse ducks. With nobody there
 * it does not come down, so you never lose it. True when it did.
 */
export function slam(round: Round): boolean {
  if (round.over || round.power < FULL) return false;
  const hits: Hit[] = [];
  for (const [hole, head] of round.heads.entries()) {
    if (!head || head.who === "nurse") continue;
    const { who, id, up } = head;
    const grade = bandOf(up);
    hits.push({ hole, who, id, up, grade, points: worthOf(head, grade) });
    round.grades[grade]++;
    gone(round, hole, 1);
  }
  if (hits.length === 0) return false;
  const points = hits.reduce((sum, h) => sum + h.points, 0);
  round.power = 0;
  round.slams++;
  round.points += points;
  round.bonks += hits.length;
  round.row += hits.length;
  round.next = Math.max(round.next, round.time + 1.5);
  round.told.push({ what: "slam", hits, points });
  return true;
}

/** Slow at both ends, from 0 to 1. */
export function smooth(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
}
