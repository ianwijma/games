/**
 * One throw of dice on a table, worked out from the hand until all of them lie still. The same throw ends the same
 * on every page, to the last bit: so everything that goes in uses only + - * / and the square root, and never
 * `Math.sin`, which browsers round in their own way. Pure.
 */
import { type Engine, POSE } from "../engine";
import { mixed, type Quat, type Three } from "../turn";
import { DIE, isFlat, topOf } from "./die";

/** The cloth, with a wall at every side. You stand at the front (z more than 0) and throw to the back. */
export interface DiceTable {
  /** Half of the cloth, in centimetres. */
  wide: number;
  deep: number;
}
/** What the owner threw on, and called good. */
export const TABLE: DiceTable = { wide: 11, deep: 19 };
const CLOTH = { grip: 0.4, bounce: 0.45 };
/** Rubber. */
const WALL = { grip: 0.5, bounce: 0.6 };

/** What a hand gives, small enough to send to every page. */
export interface Thrown {
  /** Where the hand lets go. */
  from: Three;
  /** How far to the side: -1 is all to the left, 0 straight to the back. */
  aside: number;
  /** Centimetres a second. */
  speed: number;
  /** How the dice lie in the hand, and how each of them turns. */
  seed: number;
}
/**
 * What a throw can be. A page may get anything: outside of this it is no throw. `edge`: a hand stays this far from a
 * wall, or a die could begin inside it. `back`: and it lets go at the front half of the table.
 */
export const LIMITS = { aside: 0.65, speed: [110, 430], up: [4, 9], edge: 3.8, back: -1 } as const;
const clamp = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));
/** The nearest place where a hand can be. */
export const reach = ([x, y, z]: Three, { wide, deep }: DiceTable = TABLE): Three => {
  const { up, edge, back } = LIMITS;
  return [clamp(x, edge - wide, wide - edge), clamp(y, ...up), clamp(z, back, deep - edge)];
};
/** The nearest swipe that can be a throw. */
export const swing = ({ aside, speed }: Pick<Thrown, "aside" | "speed">) => ({
  aside: clamp(aside, -LIMITS.aside, LIMITS.aside),
  speed: clamp(speed, ...LIMITS.speed),
});

/** Radians a second for every centimetre a second. A machine that throws as a good player has 0.065: a hand is wilder. */
const SPIN = 0.095;
/** Pictures a second that are written down: often enough for slow motion. */
const RATE = 240;
/** The longest that a throw may take, in seconds. */
const LONGEST = 6;
/** So long they have to lie still before it counts. */
const SURE = 0.25;

export type Against = "cloth" | "wall" | "die";
/** Something to hear. */
export interface Hit {
  /** Seconds from when the hand let go. */
  at: number;
  /** How hard, in centimetres a second. */
  hard: number;
  x: number;
  against: Against;
}
export interface Flight {
  dice: number;
  /** Seconds until all of them lie still. */
  seconds: number;
  /** When each of them turns over for the last time. */
  settles: readonly number[];
  hits: readonly Hit[];
  /** Where a die is, after so many seconds. After the end it lies there. */
  at(die: number, seconds: number): { at: Three; turn: Quat };
}

/** Luck from a number: the same number gives the same row, from 0 to 1. */
function luckOf(seed: number): (from: number, to: number) => number {
  let state = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0 || 1;
  return (from, to) => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return from + ((to - from) * state) / 4294967296;
  };
}
/** Any turn, all as likely. */
function anyTurn(luck: (from: number, to: number) => number): Quat {
  for (;;) {
    const q = [luck(-1, 1), luck(-1, 1), luck(-1, 1), luck(-1, 1)] as const;
    const l = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3];
    if (l < 0.05 || l > 1) continue;
    const k = 1 / Math.sqrt(l);
    return [q[0] * k, q[1] * k, q[2] * k, q[3] * k];
  }
}

/** Where `dice` of them are in a hand at this place: beside each other, and never in each other. */
export const inHand = ([x, y, z]: Three, dice: number, aside: number): Three[] => {
  const ahead = Math.sqrt(1 - aside * aside);
  return Array.from({ length: dice }, (_, k) => {
    // A corner is 0.87 of a side away from the middle: closer than this they could touch.
    const off = (k - (dice - 1) / 2) * DIE.size * 1.8;
    return [x + ahead * off, y, z + aside * off];
  });
};

/** Null: one of them leans on something, lies on the other one, or never lies still. In a casino it does not count either. */
function attempt(
  engine: Engine,
  table: DiceTable,
  { from, aside, speed }: Thrown,
  seed: number,
  dice: number,
): Flight | null {
  const world = engine.open(4);
  const { wide, deep } = table;
  const [far, high] = [10, 80];
  // Every wall is beside the cloth and goes under it, so there is no slit between them.
  const cloth = world.still({
    at: [0, -5, 0],
    size: [2 * (wide + far), 10, 2 * (deep + far)],
    ...CLOTH,
  });
  for (const side of [-1, 1]) {
    const size = [2 * (wide + far), high, 2 * (deep + far)] as const;
    const middle = high / 2 - 10;
    world.still({ at: [side * (wide + far / 2), middle, 0], size: [far, high, size[2]], ...WALL });
    world.still({ at: [0, middle, side * (deep + far / 2)], size: [size[0], high, far], ...WALL });
  }

  const luck = luckOf(seed);
  const ahead = Math.sqrt(1 - aside * aside);
  // Ahead is where they go, and side is to the right of that.
  const along = (forward: number, right: number, up: number): Three => [
    aside * forward + ahead * right,
    up,
    -ahead * forward + aside * right,
  ];
  const lift = 12 + speed * 0.09;
  for (const [x, y, z] of inHand(from, dice, aside)) {
    const [dx, , dz] = along(luck(-0.6, 0.6), 0, 0);
    const at: Three = [x + dx, y + luck(-0.4, 0.4), z + dz];
    const go = along(speed * luck(0.94, 1.06), speed * luck(-0.07, 0.07), lift * luck(0.9, 1.1));
    // Forward over its edge, as it rolls out of a hand, and a bit any other way.
    const spin = speed * SPIN;
    const roll = along(0, -spin * luck(0.6, 1.2), 0);
    const wild = spin * 0.45;
    const turn: Three = [
      roll[0] + wild * luck(-1, 1),
      roll[1] + wild * luck(-1, 1),
      roll[2] + wild * luck(-1, 1),
    ];
    const { size, ...stuff } = DIE;
    const own = anyTurn(luck);
    world.kick(world.block({ ...stuff, size: [size, size, size], at, turn: own }), go, turn);
  }

  const track: number[] = [];
  const hits: Hit[] = [];
  let calm = 0;
  const write = () => {
    const poses = world.poses();
    let moves = false;
    for (let k = 0; k < dice; k++) {
      const p = poses.subarray(k * POSE, (k + 1) * POSE);
      for (let i = 0; i < 7; i++) track.push(p[i] as number);
      const [vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0] = p.subarray(7);
      moves ||= vx * vx + vy * vy + vz * vz > 1 || wx * wx + wy * wy + wz * wz > 0.36;
    }
    calm = moves ? 0 : calm + 1;
  };
  write();
  const most = LONGEST * RATE;
  let frames = 0;
  while (calm <= SURE * RATE && frames < most) {
    world.frame();
    frames++;
    for (const { speed: hard, at, other } of world.knocks) {
      const against = "thing" in other ? "die" : other.still === cloth ? "cloth" : "wall";
      hits.push({ at: frames / RATE, hard, x: at[0], against });
    }
    write();
  }
  const pose = (die: number, frame: number): { at: Three; turn: Quat } => {
    const k = (Math.min(frame, frames) * dice + die) * 7;
    const n = (i: number) => track[k + i] as number;
    return { at: [n(0), n(1), n(2)], turn: [n(3), n(4), n(5), n(6)] };
  };
  const all = Array.from({ length: dice }, (_, die) => die);
  const counts = all.every((die) => {
    const { at, turn } = pose(die, frames);
    return isFlat(turn) && at[1] < DIE.size;
  });
  if (frames >= most || !counts) return null;
  const settles = all.map((die) => {
    const last = topOf(pose(die, frames).turn);
    let n = frames;
    while (n > 0 && topOf(pose(die, n - 1).turn) === last) n--;
    return n / RATE;
  });
  return {
    ...{ dice, settles, hits },
    seconds: Math.max(...settles, frames / RATE - SURE),
    at(die, seconds) {
      const n = Math.min(Math.max(0, seconds) * RATE, frames);
      const i = Math.floor(n);
      const [a, b, part] = [pose(die, i), pose(die, i + 1), n - i];
      if (part === 0) return a;
      const mix = (k: 0 | 1 | 2) => a.at[k] + (b.at[k] - a.at[k]) * part;
      return { at: [mix(0), mix(1), mix(2)], turn: mixed(a.turn, b.turn, part) };
    },
  };
}

/**
 * Works out a throw: about a millisecond on a computer. When it does not count, because a die leans or lies on
 * the other one, it is the next throw that is just as good, and every page finds the same one.
 */
export function fly(engine: Engine, thrown: Thrown, dice = 2, table: DiceTable = TABLE): Flight {
  // One in some hundreds does not count. Fifty after each other does not happen.
  for (let n = 0; n < 50; n++) {
    const flight = attempt(engine, table, thrown, thrown.seed + n, dice);
    if (flight) return flight;
  }
  throw new Error("No throw ends with all dice flat");
}

/** Makes a throw of whatever comes from another page, or null when it can not be one. */
export function readThrown(value: unknown, table: DiceTable = TABLE): Thrown | null {
  if (typeof value !== "object" || value === null) return null;
  const { from, aside, speed, seed } = value as Record<string, unknown>;
  const all = Array.isArray(from) && from.length === 3 ? [...from, aside, speed, seed] : [];
  if (all.length === 0 || !all.every((n) => typeof n === "number" && Number.isFinite(n)))
    return null;
  const read = { from: from as unknown as Three, aside, speed, seed } as Thrown;
  // What has to be moved to be a throw is none.
  const [at, swiped] = [reach(read.from, table), swing(read)];
  if (!at.every((v, k) => v === read.from[k])) return null;
  if (swiped.aside !== aside || swiped.speed !== speed) return null;
  return Number.isInteger(seed) && read.seed >= 0 && read.seed <= 2 ** 31 ? read : null;
}
