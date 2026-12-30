/**
 * What everybody can see before a race: the track with the things on it, how well each crook is oiled today, and how
 * fast the cop comes. Pure.
 */
import { CROOKS, MANY, THINGS, type Thing } from "./crooks";
import { luck } from "./luck";

/** A tick of the race, in seconds. In every tick each crook makes a step, or lies there. */
export const TICK = 0.4;
/** So far a crook comes in one tick, about, in cells. */
export const STEP = 4;

/** Something on the track that you can fall over. */
export interface Trap {
  cell: number;
  what: Thing | "banana";
  /** How big it is, from 0 to 1: you fall over a big one more often, and lie there longer. Default 0.5. */
  size?: number;
}

export interface Course {
  /** How long the track is, in cells. The car stands at the end. */
  length: number;
  /** What lies on it, for everybody, from the start to the end. */
  traps: readonly Trap[];
  /** How fast every crook is today, beside how they mostly are: about 1. */
  form: readonly number[];
}

/** How long a race can be, in seconds, about. */
export const LENGTHS = { short: 20, normal: 30, long: 45 } as const;
export type Length = keyof typeof LENGTHS;

/** How far their form goes up and down. With more the odds lie further from each other. */
const FORM = 0.035;

export function courseOf(seed: number, long: Length = "normal"): Course {
  const roll = luck(seed);
  const seconds = LENGTHS[long];
  const length = Math.round((seconds / TICK) * STEP * 0.97);
  const many = Math.max(3, Math.round(seconds / 6));
  // Not the same thing twice after each other, and the last one lies where it hurts.
  const kinds: Thing[] = [];
  while (kinds.length < many) {
    const left = THINGS.filter((t) => t !== kinds[kinds.length - 1]);
    kinds.push(left[Math.floor(roll() * left.length)] as Thing);
  }
  // They come closer together, and they get bigger: so the most happens at the end.
  const traps = kinds.map((what, k) => {
    const part = k / (many - 1);
    const away = (roll() - 0.5) * 0.04;
    return {
      what,
      cell: Math.round(length * (0.18 + 0.74 * part ** 0.85 + away)),
      size: part,
    };
  });
  const form = CROOKS.map(() => 1 + (roll() + roll() + roll() - 1.5) * (FORM / 0.5));
  return { length, traps, form };
}

/** Where the cop is after so many ticks. He gives them a start, and is a bit slower than most of them. */
export function copAt(course: Course, tick: number): number {
  const ticks = course.length / STEP;
  const late = 5;
  if (tick < late) return -26 + tick * 0.4;
  return -24 + (tick - late) * ((course.length * 0.93) / (ticks - late));
}
/** He has them when he is this close. */
export const GRAB = 3;

export const everybody = Array.from({ length: MANY }, (_, who) => who);
