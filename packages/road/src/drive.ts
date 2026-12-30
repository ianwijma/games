/**
 * No Brakes: a car that only goes faster, traffic that is always too slow, and the police behind it. This
 * is one drive, from the start to the crash. No pictures, no clock and no luck of its own: whoever shows it
 * calls `step` with a fixed time and reads `told`. Plain JSON, so a drive can be played again from its seed.
 */
import {
  addRow,
  type Course,
  hardAfter,
  KINDS,
  LANES,
  laneAt,
  laneX,
  newCourse,
  type Size,
  STREAM,
  speedAt,
  type Vehicle,
} from "./course";

/** Your car. All cars that you can choose are this big for the rules. */
export const MINE: Size = { wide: 1.8, long: 4.3, tall: 1.25 };
/** One step, in seconds. At the highest speed that is less than a metre. */
export const STEP = 1 / 120;
/** How far ahead there is traffic, in metres. */
export const AHEAD = 260;

/** How much a near miss is: 1 close, 2 very close, 3 a hair. */
export type Grade = 1 | 2 | 3;
/** What happened in a step, for the picture and the sound. `side` is -1 left, 1 right. */
export type Told =
  | { what: "pass"; id: number; side: -1 | 1; room: number; closing: number; kind: Vehicle["kind"] }
  | { what: "near"; id: number; side: -1 | 1; grade: Grade; chain: number }
  | { what: "scrape"; id: number; side: -1 | 1 }
  | { what: "free" }
  | { what: "over"; id: number; why: "crash" | "caught" };

export interface Drive extends Course {
  /** Seconds. */
  time: number;
  /** Metres a second. */
  speed: number;
  /** Metres that it drove on the asphalt, and where it is in the stream of traffic. */
  far: number;
  u: number;
  x: number;
  vx: number;
  /** The lane that the hands want. */
  lane: number;
  /** Speed on top, from near misses, and the part of the speed that a scrape left. */
  rush: number;
  dent: number;
  /** Near misses in a row, and seconds until that is over. */
  chain: number;
  left: number;
  points: number;
  misses: number;
  scrapes: number;
  /** Seconds that the police stays on your bumper. */
  hot: number;
  over: "crash" | "caught" | null;
  told: Told[];
}

/** A near miss: so many seconds were left. The hardest first. */
const LATE = [0.17, 0.3, 0.45] as const;
/** Speed that comes on top for each grade, the most of it, and in how many seconds most of it is gone. */
const RUSH = [4, 7, 11] as const;
export const MOST_RUSH = 22;
const RUSH_GOES = 3;
/** How long a row of near misses waits for the next one. */
export const CHAIN = 3.2;
/** The most that a metre counts. */
export const MOST_TIMES = 5;
/** How long the police stays after a scrape. */
export const HOT = 8;
/** The benefit of the doubt: so much less wide than the picture shows, in metres. */
export const KIND_HEART = 0.25;
/** Deeper than this into the back of something is a crash and no scrape. */
const DEEP = 0.62;
/** Seconds before you are there that a blinker goes on, that it blinks, and that the change takes. */
const [WARNS, BLINKS, CHANGES] = [2, 0.65, 0.65] as const;
/** How hard the car goes to its lane, and the most metres a second that it goes aside. */
export const [PULL, ASIDE] = [21, 30] as const;

/** What a metre counts now. */
export const timesOf = ({ chain }: Pick<Drive, "chain">): number => Math.min(MOST_TIMES, 1 + chain);

/**
 * More points than anybody can have after so many seconds: every metre as fast as it goes and worth the most.
 * For who has to believe a score that comes from somewhere else.
 */
export function mostPoints(seconds: number): number {
  const part = 0.1;
  let sum = 0;
  for (let t = 0; t < seconds; t += part) sum += speedAt(hardAfter(t + part)) + MOST_RUSH;
  return sum * part * MOST_TIMES;
}

export function newDrive(seed: number): Drive {
  const drive: Drive = {
    ...newCourse(seed),
    ...{ time: 0, speed: speedAt(hardAfter(0)), far: 0, u: 0, x: laneX(1), vx: 0, lane: 1 },
    ...{ rush: 0, dent: 1, chain: 0, left: 0, points: 0, misses: 0, scrapes: 0, hot: 0 },
    ...{ over: null, told: [] },
  };
  fill(drive);
  return drive;
}
function fill(drive: Drive) {
  while (drive.next < drive.u + AHEAD) addRow(drive);
}

/** One lane aside. False: there is no lane there. */
export function tap(drive: Drive, by: -1 | 1): boolean {
  const was = drive.lane;
  drive.lane = Math.max(0, Math.min(LANES - 1, was + by));
  return drive.lane !== was;
}

/** A driver who wants to be in another lane: first the blinker, then the car. */
function change(v: Vehicle, gap: number, closing: number) {
  if (v.lane === v.to) return;
  if (v.blinks < 0) {
    if (gap / closing < WARNS) v.blinks = 0;
    return;
  }
  v.blinks += STEP;
  const part = Math.max(0, Math.min(1, (v.blinks - BLINKS) / CHANGES));
  const [a, b] = [laneX(v.lane), laneX(v.to)];
  v.x = a + (b - a) * part * part * (3 - 2 * part) + v.off;
}

/** You are past it. How close was that? */
function past(drive: Drive, v: Vehicle, closing: number) {
  v.passed = true;
  const side = v.x < drive.x ? -1 : 1;
  drive.told.push({ what: "pass", id: v.id, side, room: v.room, closing, kind: v.kind });
  const place = LATE.findIndex((seconds) => v.spare < seconds);
  if (place < 0 || v.touched) return;
  const grade = (3 - place) as Grade;
  drive.misses++;
  drive.chain++;
  drive.left = CHAIN;
  drive.rush = Math.min(MOST_RUSH, drive.rush + (RUSH[grade - 1] as number));
  // Somebody who drives like that shakes off the police sooner.
  if (drive.hot > 0) cool(drive, grade);
  drive.told.push({ what: "near", id: v.id, side, grade, chain: drive.chain });
}
/** The police gives up after a while. */
function cool(drive: Drive, seconds: number) {
  drive.hot = Math.max(0, drive.hot - seconds);
  if (drive.hot === 0) drive.told.push({ what: "free" });
}

function end(drive: Drive, id: number, why: "crash" | "caught") {
  drive.over = why;
  drive.told.push({ what: "over", id, why });
}

/** Metal on metal. `deep` is how far the two are in each other sideways. */
function touch(drive: Drive, v: Vehicle, deep: number, fromBehind: boolean) {
  const side = v.x < drive.x ? -1 : 1;
  if (fromBehind && deep <= DEEP && drive.vx * side < -4) {
    // You were nearly out of its way. A tenth of a second too late is still in time.
    drive.x -= side * deep;
    v.spare = 0;
    return;
  }
  if (fromBehind && deep > DEEP) return end(drive, v.id, "crash");
  // Out of it, and back to a lane that is really beside it.
  drive.x -= side * deep;
  drive.vx = -side * 3;
  const back = laneAt(v.x) - side;
  if (back >= 0 && back < LANES) drive.lane = back;
  if (v.touched) return;
  v.touched = true;
  if (drive.hot > 0) return end(drive, v.id, "caught");
  drive.scrapes++;
  drive.hot = HOT;
  drive.rush = 0;
  drive.chain = 0;
  drive.dent = 0.72;
  drive.told.push({ what: "scrape", id: v.id, side });
}

/** `STEP` seconds later. What happened in it is in `told`. */
export function step(drive: Drive) {
  drive.told = [];
  if (drive.over) return;
  drive.time += STEP;
  drive.rush *= Math.exp(-STEP / RUSH_GOES);
  drive.dent += (1 - drive.dent) * (1 - Math.exp(-STEP / 1.1));
  drive.speed = (speedAt(hardAfter(drive.time)) + drive.rush) * drive.dent;
  if (drive.hot > 0) cool(drive, STEP);
  drive.left -= STEP;
  if (drive.left <= 0) drive.chain = 0;
  const closing = drive.speed - STREAM;
  drive.far += drive.speed * STEP;
  drive.points += drive.speed * STEP * timesOf(drive);
  drive.u += closing * STEP;
  drive.vx += (PULL * PULL * (laneX(drive.lane) - drive.x) - 2 * PULL * drive.vx) * STEP;
  drive.vx = Math.max(-ASIDE, Math.min(ASIDE, drive.vx));
  drive.x += drive.vx * STEP;
  for (const v of drive.traffic) {
    if (v.passed) continue;
    const { long, wide } = KINDS[v.kind];
    const half = (long + MINE.long) / 2;
    const gap = v.at - drive.u - half;
    change(v, gap, closing);
    const room = Math.abs(v.x - drive.x) - (wide + MINE.wide) / 2 + KIND_HEART;
    if (gap > 0) {
      if (v.inWay && room >= 0) v.spare = gap / closing;
      v.inWay = room < 0;
      continue;
    }
    if (gap < -2 * half) {
      past(drive, v, closing);
      continue;
    }
    v.room = Math.min(v.room, Math.max(0, room));
    // The first moment beside it: then you came from behind.
    if (room < 0) touch(drive, v, -room, gap > -closing * STEP * 1.5 - 0.3);
    if (drive.over) return;
  }
  // Long after it is out of sight, also for a camera that stands far back.
  if (drive.traffic.some((v) => v.at < drive.u - 60)) {
    drive.traffic = drive.traffic.filter((v) => v.at >= drive.u - 60);
  }
  fill(drive);
}
