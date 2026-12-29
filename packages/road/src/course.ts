/**
 * What stands in your way: rows of traffic, and always a lane that is free. Metres and seconds. Pure.
 *
 * All traffic drives equally fast. So seen from the traffic it stands still, and your car goes past it: a
 * course that can be checked beforehand. `at` is a place in that stream, not on the asphalt.
 */

export const LANES = 4;
/** How wide a lane is. */
export const LANE = 3.4;
/** From the middle of the road to its edge. */
export const EDGE = (LANES * LANE) / 2;
/** The middle of a lane. The first one is on the left. */
export const laneX = (lane: number): number => (lane - (LANES - 1) / 2) * LANE;
/** The lane that is closest to a place on the road. */
export const laneAt = (x: number): number =>
  Math.max(0, Math.min(LANES - 1, Math.round(x / LANE + (LANES - 1) / 2)));

export interface Size {
  wide: number;
  long: number;
  tall: number;
}
export const KINDS = {
  car: { wide: 1.85, long: 4.4, tall: 1.4 },
  van: { wide: 2, long: 5.6, tall: 2.3 },
  truck: { wide: 2.45, long: 11, tall: 3.5 },
} as const satisfies Record<string, Size>;
export type Kind = keyof typeof KINDS;

export interface Vehicle {
  id: number;
  row: number;
  kind: Kind;
  /** From 0 to 1: which paint it gets, for whoever draws it. */
  look: number;
  /** Its middle, in metres along the stream. */
  at: number;
  x: number;
  /** Where it drives, and where it goes. The same for most of them. */
  lane: number;
  to: number;
  /** A bit beside the middle of its lane. */
  off: number;
  /** Seconds since its blinker went on, or below nothing: not yet. */
  blinks: number;
  /** You are heading straight for it. */
  inWay: boolean;
  /** Seconds that were left when you got out of its way for the last time. */
  spare: number;
  /** The least room that there was beside it, in metres. */
  room: number;
  passed: boolean;
  touched: boolean;
}

/** Luck that is part of the state, so a drive can be played again from its seed. */
export interface Luck {
  luck: number;
}
export function chance(of: Luck): number {
  of.luck = (of.luck + 0x6d2b79f5) >>> 0;
  let t = of.luck;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const oneOf = (of: Luck, n: number) => Math.floor(chance(of) * n);

/** How fast the traffic drives, in metres a second: 60 km/h. */
export const STREAM = 16.7;
/** How fast your car goes by itself, `hard` seconds into the drive. It never stops growing. */
export const speedAt = (hard: number): number => 30 + 46 * (1 - Math.exp(-hard / 62)) + 0.11 * hard;

/**
 * The road follows from its seed alone, and never from how somebody drives: so two people can drive the
 * same one, on the same day or against each other.
 */
export interface Course extends Luck {
  traffic: Vehicle[];
  rows: number;
  /** The free lane of the last row, and where the next row comes. */
  free: number;
  next: number;
  /** How far in the drive that is for a car without near misses, in seconds, and how fast that clock goes. */
  clock: number;
  times: number;
  /** Rows until the road is open for a moment. */
  rest: number;
  ids: number;
}
export function newCourse(seed: number, clock: number, times: number): Course {
  // The first row is a bit more than two seconds away.
  const next = (speedAt(clock) - STREAM) * 2.4;
  return {
    ...{ luck: seed >>> 0, traffic: [], rows: 0, free: 1, next, clock, times, rest: 12, ids: 0 },
  };
}

/** From `a` at the start to `b` later on. After `seconds` two thirds of the way is done. */
const grows = (a: number, b: number, hard: number, seconds: number) =>
  b + (a - b) * Math.exp(-hard / seconds);
/** Seconds from one row to the next. */
export const beatOf = (hard: number): number => grows(1.4, 0.62, hard, 48);

/** One more row. */
export function addRow(course: Course) {
  const { free: was, clock: hard, next: from } = course;
  /** How fast you come closer to the traffic there. */
  const closing = speedAt(hard) - STREAM;
  // Two lanes aside is a lot to ask, so only later and not often.
  const far = chance(course) < grows(0, 0.3, hard, 60) ? 2 : 1;
  // Mostly the lane where you just were is closed: standing still is never the answer for long.
  const stays = chance(course) > grows(0.62, 0.9, hard, 40);
  const ways = [-far, far].filter((by) => was + by >= 0 && was + by < LANES);
  const near = [-1, 1].filter((by) => was + by >= 0 && was + by < LANES);
  const list = ways.length > 0 ? ways : near;
  const free = stays ? was : was + (list[oneOf(course, list.length)] as number);
  const full = grows(0.42, 0.86, hard, 55);
  const taken = new Set([free]);
  // Two lanes aside takes longer, so there is more road for it.
  if (Math.abs(free - was) > 1) course.next += closing * 0.5;
  let longest = 0;
  for (let lane = 0; lane < LANES; lane++) {
    if (taken.has(lane)) continue;
    // Where you just were there is always something, unless the free lane stayed.
    if (lane !== was && chance(course) > full) continue;
    taken.add(lane);
    const roll = chance(course);
    const kind: Kind =
      roll < grows(0, 0.16, hard, 25) ? "truck" : roll < grows(0.1, 0.36, hard, 25) ? "van" : "car";
    // Somebody changes lanes in front of you, but never into the lane that is free.
    const side = [lane - 1, lane + 1].filter((to) => to >= 0 && to < LANES && !taken.has(to));
    const goes = kind !== "truck" && side.length > 0 && chance(course) < grows(0, 0.34, hard, 45);
    const to = goes ? (side[oneOf(course, side.length)] as number) : lane;
    taken.add(to);
    // Not in one straight line, or it looks like a wall.
    const back = chance(course) * 3;
    const off = (chance(course) - 0.5) * 0.5;
    const { long } = KINDS[kind];
    longest = Math.max(longest, back + long);
    course.traffic.push({
      ...{ id: course.ids++, row: course.rows, kind, look: chance(course), lane, to, off },
      ...{ at: course.next + back + long / 2, x: laneX(lane) + off, blinks: -1 },
      ...{ inWay: false, spare: 9, room: 9, passed: false, touched: false },
    });
  }
  course.free = free;
  course.rows++;
  course.rest--;
  course.next += longest * 0.8 + closing * beatOf(hard);
  if (course.rest <= 0) {
    // An open road, to breathe and to feel how fast it goes by now.
    course.rest = 20 + oneOf(course, 9);
    course.next += closing * 3;
  }
  course.clock += ((course.next - from) / closing) * course.times;
}
