/** How a player looks from outside, and where all of them are. */
import { Reader, Writer } from "../bytes";

// --- Up: a player's own character ---

/** How a player looks from outside. In a shop or on a train others do not see them on the street. */
export const POSES = [
  "stand",
  "walk",
  "run",
  "fly",
  "flail",
  "lie",
  "climb",
  "swim",
  "drive",
  "inside",
  "ride",
  // Up in the cab of a crane.
  "crane",
  // On a platform, or on the stairs to it. There and on a train `h` says on which floor.
  "station",
  // In a car that somebody else drives.
  "along",
  // Cannot get up without help, and helps somebody up.
  "down",
  "help",
  // In a hospital: in bed, and on their feet in a gown.
  "bed",
  "gown",
  // In a station: in the orange suit of a cell, in bed there or on their feet. And caught, with their hands up.
  "bunk",
  "suit",
  "caught",
  // On a stool in a casino, or on their feet at a table there.
  "plays",
  "bets",
  // On the street with a sack of a job on their back.
  "hauls",
  // In a big bin, with the lid over their head.
  "bin",
] as const;
export type PoseState = (typeof POSES)[number];

export interface Pose {
  x: number;
  y: number;
  /** How high the ground is there, and how high they are above it. */
  h: number;
  z: number;
  dir: number;
  v: number;
  state: PoseState;
  /** For somebody in a shop: which one, as a number. */
  shop: number;
  burns: boolean;
  /** The cannon of their fire engine is on. */
  sprays: boolean;
  /** They wear a helmet. */
  helmet: boolean;
  /** They wear the suit of `play/boiler.ts`. Only there when they do. */
  boiler?: true;
  /** From 0 to 100, and seconds left for who is down. */
  health: number;
  armour: number;
  left: number;
  /** What is in their hands, by its number in `ARMS`, and a count that goes up with every blow. */
  arm: number;
  blows: number;
  /** What their car lets others hear: see `soundsOf`. */
  sound: number;
}
/** The horn and the radio of the car somebody drives, as one byte. `radio`: the number of the station, or 0 for off. */
export const soundOfCar = (horn: boolean, radio: number): number =>
  (horn ? 1 : 0) | (Math.min(127, radio) << 1);
export const soundsOf = (sound: number): { horn: boolean; radio: number } => ({
  horn: (sound & 1) > 0,
  radio: sound >> 1,
});

// --- Down: where everybody is ---

/** All players in seat order, packed. */
export interface Snapshot {
  p: string;
}
export interface Seen extends Pose {
  /** The number of the loose car they sit in, or 0. */
  car: number;
  /** They have cash on them, and so much that everybody sees it. */
  cash: boolean;
  flashy: boolean;
}

export function packSeats(list: readonly (Seen | null)[]): string {
  const w = new Writer();
  for (const s of list) {
    w.u8(s ? POSES.indexOf(s.state) + 1 : 0);
    if (!s) continue;
    const has = (s.cash ? 4 : 0) | (s.flashy ? 8 : 0) | (s.helmet ? 16 : 0);
    w.u8((s.burns ? 1 : 0) | (s.sprays ? 2 : 0) | has | (s.boiler ? 32 : 0));
    w.i32(s.x * 100);
    w.i32(s.y * 100);
    w.i16(s.h * 100);
    w.i16(s.z * 100);
    w.turn16(s.dir);
    w.u8(s.v * 4);
    w.u16(s.car);
    w.u32(s.shop);
    // Never 0 for somebody who still stands.
    w.u8(Math.ceil(s.health));
    w.u8(Math.ceil(s.armour));
    w.u8(Math.ceil(s.left));
    w.u8(s.arm);
    w.u8(s.blows);
    w.u8(s.sound);
  }
  return w.text();
}
export function readSeats(text: string): (Seen | null)[] {
  const r = new Reader(text);
  const out: (Seen | null)[] = [];
  while (r.left > 0) {
    const state = POSES[r.u8() - 1];
    if (!state) {
      out.push(null);
      continue;
    }
    const flags = r.u8();
    const [x, y, h, z] = [r.i32() / 100, r.i32() / 100, r.i16() / 100, r.i16() / 100];
    const [dir, v, car, shop] = [r.turn16(), r.u8() / 4, r.u16(), r.u32()];
    const [health, armour, left] = [r.u8(), r.u8(), r.u8()];
    const [arm, blows, sound] = [r.u8(), r.u8(), r.u8()];
    const has = { cash: (flags & 4) > 0, flashy: (flags & 8) > 0, helmet: (flags & 16) > 0 };
    const own = { burns: (flags & 1) > 0, sprays: (flags & 2) > 0, ...has };
    const how = { health, armour, left, arm, blows, sound };
    const suit = (flags & 32) > 0 ? { boiler: true as const } : {};
    out.push({ x, y, h, z, dir, v, state, car, shop, ...own, ...suit, ...how });
  }
  return out;
}
