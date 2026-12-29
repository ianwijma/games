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
/** It is a quick game: it begins as if you drove for a while already, and it gets harder quickly. */
const [FROM, TIMES] = [35, 1.3] as const;
/** How hard it is after so many seconds without near misses. */
export const hardAfter = (seconds: number): number => FROM + seconds * TIMES;
/** How fast your car goes by itself. It never stops growing. */
export const speedAt = (hard: number): number => 30 + 46 * (1 - Math.exp(-hard / 62)) + 0.11 * hard;

/** From `a` at the start to `b` later on. After `seconds` two thirds of the way is done. */
const grows = (a: number, b: number, hard: number, seconds: number) =>
  b + (a - b) * Math.exp(-hard / seconds);
/** Seconds from one row to the next. */
export const beatOf = (hard: number): number => grows(1.4, 0.62, hard, 48);

/**
 * The road follows from its seed alone, and never from how somebody drives: so everybody has the same road
 * of today.
 */
export interface Course extends Luck {
  traffic: Vehicle[];
  rows: number;
  /** The free lane of the last row, all lanes that were open in it, and where the next row comes. */
  free: number;
  open: number[];
  /** Lanes of the last row with something in them that you cannot see past. */
  tall: number[];
  /** Where the last thing in every lane ends. */
  fronts: number[];
  next: number;
  /** How hard it is there. */
  hard: number;
  /** Rows until the last one of an easy stretch. */
  rest: number;
  ids: number;
}
export function newCourse(seed: number): Course {
  // The first row is a bit more than two seconds away.
  const next = (speedAt(FROM) - STREAM) * 2.4;
  return {
    ...{ luck: seed >>> 0, traffic: [], rows: 0, free: 1, open: [1], next, hard: FROM },
    ...{ tall: [], fronts: [0, 0, 0, 0], rest: 15, ids: 0 },
  };
}

/** Rows in a stretch where your lane stays free, to breathe. There are cars in it: an empty road looks broken. */
const EASY = 3;
/** Metres between two cars in a queue: at least, and at most so many more. How often one more comes. */
const QUEUE = [4.5, 3.5] as const;
const OFTEN = 0.85;
/** Metres that stay free between a queue and the next row. */
const ROOM = 9;
/** A car that drives so much further than the start of its row. */
function put(course: Course, kind: Kind, lane: number, to: number, further: number) {
  const { long } = KINDS[kind];
  const off = (chance(course) - 0.5) * 0.5;
  course.traffic.push({
    ...{ id: course.ids++, row: course.rows, kind, look: chance(course), lane, to, off },
    ...{ at: course.next + further + long / 2, x: laneX(lane) + off, blinks: -1 },
    ...{ inWay: false, spare: 9, room: 9, passed: false, touched: false },
  });
  const end = further + long;
  for (const l of [lane, to]) course.fronts[l] = course.next + end;
  return end;
}
/** Which way it goes from the free lane of the last row to that of the next one. */
function nextFree(course: Course, easy: boolean): number {
  const { free: was, hard } = course;
  // Mostly the lane where you just were is closed: standing still is never the answer for long.
  if (easy || chance(course) > grows(0.62, 0.9, hard, 40)) return was;
  // Two lanes aside is a lot to ask, so only later and not often.
  const far = chance(course) < grows(0, 0.3, hard, 60) ? 2 : 1;
  const inside = (by: number) => was + by >= 0 && was + by < LANES;
  const ways = [-far, far].filter(inside);
  const list = ways.length > 0 ? ways : [-1, 1].filter(inside);
  return was + (list[oneOf(course, list.length)] as number);
}

/** One more row, and what drives between that one and the last. */
export function addRow(course: Course) {
  const { free: was, hard, next: from } = course;
  /** How fast you come closer to the traffic there. */
  const closing = speedAt(hard) - STREAM;
  const easy = course.rest <= EASY;
  const free = nextFree(course, easy);

  // Rows are a time apart, so the faster it goes the more metres are between them. Behind the last row, cars
  // that are in nobody's way fill that up: never between a lane where you can be and the free one of this row.
  const [low, high] = [Math.min(free, ...course.open), Math.max(free, ...course.open)];
  const gap = closing * beatOf(hard);
  if (course.rows > 0) {
    let some = false;
    for (let lane = 0; lane < LANES; lane++) {
      if ((lane >= low && lane <= high) || course.tall.includes(lane)) continue;
      // A queue: they are too close to drive in between, so what one of them hides is no surprise.
      let at = (course.fronts[lane] as number) - from;
      for (;;) {
        at += QUEUE[0] + chance(course) * QUEUE[1];
        if (at + KINDS.car.long > -ROOM || chance(course) > OFTEN) break;
        at = put(course, "car", lane, lane, at);
        some = true;
      }
    }
    if (some) course.rows++;
  }

  // Two lanes aside takes longer, so there is more road for it.
  if (Math.abs(free - was) > 1) course.next += closing * 0.4;
  const full = easy ? 0.55 : grows(0.55, 0.88, hard, 55);
  // You cannot see past a van or a truck. So behind one the lane is always open: nobody is hidden there.
  const taken = new Set([free, ...course.tall]);
  const tall: number[] = [];
  const closed = new Set<number>();
  let longest = 0;
  for (let lane = 0; lane < LANES; lane++) {
    if (taken.has(lane)) continue;
    // Where you just were there is always something, unless the free lane stayed.
    if (lane !== was && chance(course) > full) continue;
    taken.add(lane);
    const roll = chance(course);
    const kind: Kind =
      roll < grows(0, 0.15, hard, 25) ? "truck" : roll < grows(0.1, 0.3, hard, 25) ? "van" : "car";
    if (kind !== "car") tall.push(lane);
    // Somebody changes lanes in front of you, but never into the lane that is free.
    const side = [lane - 1, lane + 1].filter((to) => to >= 0 && to < LANES && !taken.has(to));
    const goes = kind === "car" && side.length > 0 && chance(course) < grows(0, 0.4, hard, 45);
    const to = goes ? (side[oneOf(course, side.length)] as number) : lane;
    taken.add(to);
    closed.add(lane).add(to);
    // Not in one straight line, or it looks like a wall.
    longest = Math.max(longest, put(course, kind, lane, to, chance(course) * 3));
  }
  course.free = free;
  course.tall = tall;
  course.open = Array.from({ length: LANES }, (_, lane) => lane).filter((l) => !closed.has(l));
  course.rows++;
  if (--course.rest <= 0) course.rest = 22 + oneOf(course, 9);
  course.next += longest * 0.8 + gap;
  course.hard += ((course.next - from) / closing) * TIMES;
}
