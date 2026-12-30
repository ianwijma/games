/**
 * The drums of a machine: which of them turn, where they stop and what there is to hear. What is drawn on them,
 * and who decides where they stop, is up to the game. Time comes from outside.
 */
import {
  aimed,
  endOf,
  isStill,
  nudged,
  speedAt,
  still,
  type Turning,
  turnedAt,
} from "../turn/turn";

/** Rounds a second, about. */
const SPEED = 1.65;
/** Every next drum lets go a bit later, in seconds. */
const LATER = 0.025;
/** How long a picture is open for the smear, in seconds. */
const OPEN = 0.0155;

export interface Turn {
  /** Seconds until the first one locks, and from each to the next. */
  first?: number;
  each?: number;
  /** From 0 to 1 for every drum: they never lock on the beat. */
  luck: () => number;
}

/** What happened since the last look. */
export interface DrumNews {
  /** Drums that locked. `left`: how many still turn after it. */
  locked: readonly { drum: number; left: number }[];
  /** Signs that went by under a pawl. */
  ticks: number;
  /** Signs a second of the quickest one. */
  speed: number;
  /** The last one has come to rest just now. */
  rest: boolean;
}

export interface Drums {
  /** They turn, or the last one still bounces. */
  readonly turning: boolean;
  /** The place of every drum that is on the line, or will be. */
  readonly places: readonly number[];
  /** Turns the drums that have a place in `to`, and leaves those with null. */
  turn(to: readonly (number | null)[], now: number, turn: Turn): void;
  /** One place on (1: the sign above the line comes down) or back (-1). */
  nudge(drum: number, way: 1 | -1, now: number): void;
  /** Call it once for every picture. */
  look(now: number): DrumNews;
  /** How far one is, in signs, and how many signs go by in one picture. */
  at(drum: number, now: number): { turned: number; smear: number };
}

export function createDrums(places: readonly number[], size: number): Drums {
  const all: Turning[] = places.map(still);
  /** Which of them still have to lock, and the last sign that ticked. */
  const wait = places.map((sign) => ({ lock: false, sign }));
  let turning = false;
  const round = (n: number) => ((n % size) + size) % size;
  const one = (i: number) => all[i] as Turning;

  return {
    get turning() {
      return turning;
    },
    get places() {
      return all.map((it) => round(endOf(it) ?? 0));
    },
    turn(to, now, { first = 0.85, each = 0.27, luck }) {
      let n = 0;
      for (const [i, place] of to.entries()) {
        if (place === null) continue;
        const from = endOf(one(i)) ?? turnedAt(one(i), now);
        const at = now + first + n * each + (luck() - 0.5) * 0.07;
        all[i] = aimed(from, { since: now + n * LATER, at, place, size, speed: size * SPEED });
        wait[i] = { lock: true, sign: Math.floor(from) };
        n++;
      }
      turning ||= n > 0;
    },
    nudge(drum, way, now) {
      all[drum] = nudged(endOf(one(drum)) ?? 0, way, now);
    },
    look(now) {
      const locked: { drum: number; left: number }[] = [];
      let [ticks, speed] = [0, 0];
      for (const [i, own] of wait.entries()) {
        if (!own.lock) continue;
        const it = one(i);
        if (it.lock && now >= it.lock.at) {
          own.lock = false;
          locked.push({ drum: i, left: wait.filter((w) => w.lock).length });
          continue;
        }
        const sign = Math.floor(turnedAt(it, now));
        if (sign !== own.sign) ticks++;
        own.sign = sign;
        speed = Math.max(speed, Math.abs(speedAt(it, now)));
      }
      const rest = turning && all.every((it) => isStill(it, now));
      if (rest) turning = false;
      return { locked, ticks, speed, rest };
    },
    at(drum, now) {
      const it = one(drum);
      const smear = isStill(it, now) ? 0 : Math.min(3, Math.abs(speedAt(it, now)) * OPEN);
      return { turned: turnedAt(it, now), smear };
    },
  };
}
