/**
 * No Brakes: a car that only goes faster, traffic that is always too slow, and the police behind it. This
 * is one drive, from the start to the crash. No pictures, no clock and no luck of its own: whoever shows it
 * calls `step` with a fixed time and reads `told`. Plain JSON, so a drive can be played again from its seed.
 */
import {
  addRow,
  type Course,
  EDGE,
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

/** Your car. */
export const MINE: Size = { wide: 1.8, long: 4.3, tall: 1.25 };
/** One step, in seconds. At the highest speed that is less than a metre. */
export const STEP = 1 / 120;
/** How far ahead there is traffic, in metres. */
export const AHEAD = 260;

/** How you steer. `lanes`: a tap is a lane. `thumb`: the car goes where your thumb goes. `hold`: left or right as long as you press. */
export type Steer = "lanes" | "thumb" | "hold";
/** What a near miss gives: more speed, more points for every metre, or both. */
export type Gives = "speed" | "points" | "both";
/** What a scrape does: it is the end, or it costs speed and brings the police. Driving into the back of something is always the end. */
export type Scrape = "end" | "police";
export type Pace = "calm" | "normal" | "wild";
export interface Rules {
  steer: Steer;
  gives: Gives;
  scrape: Scrape;
  pace: Pace;
}
export const RULES: Rules = { steer: "thumb", gives: "both", scrape: "police", pace: "normal" };
/** How far in the drive it begins, in seconds, and how fast that clock goes. */
const PACES: Record<Pace, readonly [from: number, times: number]> = {
  calm: [0, 0.6],
  normal: [6, 1],
  wild: [35, 1.3],
};

/** How much a near miss is: 1 close, 2 very close, 3 a hair. */
export type Grade = 1 | 2 | 3;
/** What happened in a step, for the picture and the sound. `side` is -1 left, 1 right. */
export type Told =
  | { what: "pass"; id: number; side: -1 | 1; room: number; closing: number }
  | { what: "near"; id: number; side: -1 | 1; grade: Grade; chain: number }
  | { what: "scrape"; id: number; side: -1 | 1 }
  | { what: "rail"; side: -1 | 1 }
  | { what: "over"; id: number; why: "crash" | "caught" };

export interface Drive extends Course {
  rules: Rules;
  /** Seconds. */
  time: number;
  /** Metres a second. */
  speed: number;
  /** Metres that it drove on the asphalt, and where it is in the stream of traffic. */
  far: number;
  u: number;
  x: number;
  vx: number;
  /** What the hands want: a lane, a place on the road, or a side from -1 to 1. */
  lane: number;
  aim: number;
  hold: number;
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

/** Seconds on the clock that makes it harder. */
export const hardOf = ({ time, rules }: Pick<Drive, "time" | "rules">): number => {
  const [from, times] = PACES[rules.pace];
  return from + time * times;
};

/** A near miss: how many seconds were left, or how many metres beside it. The hardest first. */
const LATE = [0.17, 0.3, 0.45] as const;
const CLOSE = [0.3, 0.48, 0.75] as const;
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
const KIND_HEART = 0.25;
/** Deeper than this into the back of something is a crash and no scrape. */
const DEEP = 0.62;
/** Seconds before you are there that a blinker goes on, that it blinks, and that the change takes. */
const [WARNS, BLINKS, CHANGES] = [2, 0.65, 0.65] as const;

export const timesOf = ({ chain, rules }: Pick<Drive, "chain" | "rules">): number =>
  rules.gives === "speed" ? 1 : Math.min(MOST_TIMES, 1 + chain);

export function newDrive(seed: number, rules: Rules = RULES): Drive {
  const drive: Drive = {
    ...newCourse(seed, ...PACES[rules.pace]),
    rules: { ...rules },
    ...{ time: 0, speed: 0, far: 0, u: 0, x: laneX(1), vx: 0 },
    ...{ lane: 1, aim: laneX(1), hold: 0, rush: 0, dent: 1, chain: 0, left: 0 },
    ...{ points: 0, misses: 0, scrapes: 0, hot: 0, over: null, told: [] },
  };
  drive.speed = speedAt(hardOf(drive));
  fill(drive);
  return drive;
}
function fill(drive: Drive) {
  while (drive.next < drive.u + AHEAD) addRow(drive);
}

/** One lane aside. */
export function tap(drive: Drive, by: -1 | 1) {
  drive.lane = Math.max(0, Math.min(LANES - 1, drive.lane + by));
}
/** The thumb went so many metres aside. */
export function drag(drive: Drive, by: number) {
  const most = EDGE - MINE.wide / 2;
  drive.aim = Math.max(-most, Math.min(most, drive.aim + by));
}
export function hold(drive: Drive, side: number) {
  drive.hold = Math.max(-1, Math.min(1, side));
}

/** How hard the car goes to where it has to be, and the most metres a second that it goes aside. */
const PULLS = { lanes: [21, 30], thumb: [19, 21] } as const;
/** Holding: metres a second aside, what the speed adds to that, and in how many seconds it is there. */
const [HOLD_SIDE, HOLD_MORE, HOLD_IN] = [8, 0.075, 0.075] as const;

function aside(drive: Drive) {
  const { steer } = drive.rules;
  if (steer === "hold") {
    const most = HOLD_SIDE + drive.speed * HOLD_MORE;
    drive.vx += (drive.hold * most - drive.vx) * (1 - Math.exp(-STEP / HOLD_IN));
  } else {
    const [pull, most] = PULLS[steer];
    const to = steer === "lanes" ? laneX(drive.lane) : drive.aim;
    drive.vx += (pull * pull * (to - drive.x) - 2 * pull * drive.vx) * STEP;
    drive.vx = Math.max(-most, Math.min(most, drive.vx));
  }
  drive.x += drive.vx * STEP;
  const most = EDGE - MINE.wide / 2 + 0.2;
  if (Math.abs(drive.x) <= most) return;
  const side = drive.x < 0 ? -1 : 1;
  if (Math.abs(drive.vx) > 2) drive.told.push({ what: "rail", side });
  drive.x = side * most;
  drive.vx = 0;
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

const gradeOf = (value: number, steps: readonly [number, number, number]): 0 | Grade =>
  value < steps[0] ? 3 : value < steps[1] ? 2 : value < steps[2] ? 1 : 0;

/** You are past it. How close was that? */
function past(drive: Drive, v: Vehicle, closing: number) {
  v.passed = true;
  const side = v.x < drive.x ? -1 : 1;
  drive.told.push({ what: "pass", id: v.id, side, room: v.room, closing });
  const grade = Math.max(gradeOf(v.spare, LATE), gradeOf(v.room, CLOSE)) as 0 | Grade;
  if (grade === 0 || v.touched) return;
  drive.misses++;
  drive.chain++;
  drive.left = CHAIN;
  if (drive.rules.gives !== "points") {
    drive.rush = Math.min(MOST_RUSH, drive.rush + (RUSH[grade - 1] as number));
  }
  // Somebody who drives like that shakes off the police sooner.
  drive.hot = Math.max(0, drive.hot - grade);
  drive.told.push({ what: "near", id: v.id, side, grade, chain: drive.chain });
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
  if (drive.rules.scrape === "end" || (fromBehind && deep > DEEP)) return end(drive, v.id, "crash");
  // Out of it, and a bit back to where it came from.
  drive.x -= side * deep;
  drive.vx = -side * 3;
  drive.aim = drive.x - side * 0.25;
  // Back to a lane that is really beside it.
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
  drive.speed = (speedAt(hardOf(drive)) + drive.rush) * drive.dent;
  drive.hot = Math.max(0, drive.hot - STEP);
  drive.left -= STEP;
  if (drive.left <= 0) drive.chain = 0;
  const closing = drive.speed - STREAM;
  drive.far += drive.speed * STEP;
  drive.points += drive.speed * STEP * timesOf(drive);
  drive.u += closing * STEP;
  aside(drive);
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
  if (drive.traffic.some((v) => v.at < drive.u - 40)) {
    drive.traffic = drive.traffic.filter((v) => v.at >= drive.u - 40);
  }
  fill(drive);
}
