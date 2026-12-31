/**
 * What goes between a player's page and the town on the owner's device. See
 * docs/crime-or-die/into-the-game.md, "Rules of the wire".
 *
 * Up, 30 times a second: where a player is, the car they drive, and what they did (`Controls`).
 * Down: where all players are (`Snapshot`), what is close to one of them (`Near`), and what happened
 * (`TownEvent`). Everything that comes in is checked here before anybody uses it.
 */
import type { Watched } from "../casino/eyes";
import type { TableView } from "../casino/table";
import type { Turned } from "../drive/heft";
import { FLEET, type Rgb, TRAILERS, type TrailerName } from "../drive/vehicles";
import { type Gear, NONE } from "../people/arms";
import {
  ALLEY_FOLK,
  CREW,
  FOLK,
  type Head,
  type Item,
  type Kind,
  type Look,
  YARD_FOLK,
} from "../people/folk";
import type { Mouth, Strip } from "../play/blocks";
import type { Haul } from "../play/burglary";
import type { Flying } from "../play/chopper";
import type { Gain } from "../play/combo";
import type { Sight } from "../play/effects";
import { DEALS, type Garage, PLACES, STOCK } from "../play/garage";
import type { Hit, HitList, What } from "../play/hitlist";
import type { HoseLine } from "../play/hoses";
import type { JobBoard } from "../play/jobs";
import type { JobSight } from "../play/jobsight";
import { type Law, MOST_HEAT, noLaw } from "../play/law";
import { ENDS, type End, type Past, type Stats } from "../play/lives";
import type { Patch } from "../play/oil";
import type { RaceSight } from "../play/races";
import { OUTSIDE, type Pool } from "../play/shells";
import type { Muzzle } from "../play/shots";
import type { Shove } from "../play/shove";
import type { BagMark, Drop } from "../play/supplies";
import { type OwnSteps, packOwn, STEPS, UPS, unpackOwn } from "../play/upgrades";
import type { Wanted } from "../play/wanted";
import { HASTES } from "../shops/comings";
import { FINDS, type Find } from "../shops/finds";
import { KNOWN } from "../shops/lawconsts";
import type { State } from "../traffic/people";
import { Reader, Writer } from "./bytes";
import type { Dice } from "./cities";
import { PARTS } from "./parts";
import type { Run } from "./run";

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
/** The car somebody drives, as their own device has it. */
export interface Wheels {
  /** What it is: see `refs` in `city.ts`. */
  ref: string;
  x: number;
  y: number;
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  h: number;
  vh: number;
  steer: number;
  braking: boolean;
  /** Its nitro burns. */
  burst: boolean;
  /** Its lamps are off. */
  dim: boolean;
  damage: number;
  /** How often it got better, as this device knows. Damage of before the last time does not count. */
  mends: number;
  /** How it is turned in space, when it does not stand straight. */
  tilt: Turned | null;
  /** The digger's arm, when it swings. */
  arm: number | null;
  trailer: { x: number; y: number; dir: number } | null;
}
/** The crane somebody works or the forklift they drive, and what they lifted with it. */
export interface Rig {
  /** The key of the crane. Empty: it is a forklift, or the big grabber of the harbour. */
  crane: string;
  /** Where the hook hangs: on the crane, and on the map. */
  turn: number;
  out: number;
  high: number;
  x: number;
  y: number;
  load: {
    ref: string;
    x: number;
    y: number;
    h: number;
    dir: number;
    vx: number;
    vy: number;
  } | null;
}
/** A car at the moment it hits something. */
type Moving = [x: number, y: number, dir: number, vx: number, vy: number, spin: number];
/**
 * What a player did to the town.
 * - in, out: gets into a car, or is out of it again. `wild`: it drives on without them.
 * - along, off: sits down beside whoever drives it, or is out of there again.
 * - hit: their car runs into this one.
 * - pull: it comes loose, without a blow of their car.
 * - run: their car runs somebody over. push: something else knocks somebody over.
 * - smash, cart, panel: a small thing, a food cart or a piece of fence breaks. glass: a pane of a shop window, or another
 *   piece of a building or of what stands in it.
 * - gone: their car sank. drop, hook: a trailer comes off, or on. sell: to who buys stolen cars.
 * - better: in a safehouse they want the next step of an upgrade. The owner's device says whether they get it.
 * - pay: they bought something. spend: in a safehouse, with the money of the team. lose: the police took it. bank: all they
 *   have on them goes to the bank, at a teller. mend: the garage made their car whole. look: other clothes or hair.
 * - bag: all they have on them lies there now, in a bag. `lost`: they did not choose to. grab: they pick up this one. rob:
 *   what this player has on them falls beside them.
 * - help: they helped this player up.
 * - punch: a blow that does not knock somebody over by itself, dent: one on a car, strike: on another player. seat: bullets go
 *   through a car, and hit whoever sits there.
 * - launch: a rocket or a bottle left their hands. torch, light, scald, kindle: fire on somebody, a tree, another player, a
 *   spot in the shop they are in or shoot into.
 * - inside: a blow, a bullet or fire on somebody in the shop they are in, by their number there.
 * - yield: they do not want to wait until the patrol car is at the station. wanted: an officer in the station they are in
 *   saw what they did, so the police want them this much. caught: and got hold of them. paint: another colour for their car.
 * - sit: they sit down on this stool of a machine or a table, in this shop. rise: they get up. bet: what they want there, and
 *   for how many dollars. dice: they let go of them. cough: from behind the dealer they tell the table which card is hidden.
 * - job: they do something for the job of the group, by its number in `DOES`, or hold on to it for as long as `on`.
 * - gate: they open the big door of the warehouse with this number.
 * - holdup: they point a gun at whoever stands behind the till of this shop. till: and let go of it again.
 * - door: they broke open the door of this room, on this floor of a hotel. search: and went through the room.
 */
export type Report =
  | ["in", string]
  | ["out", ...Moving, h: number, damage: number, wild: boolean]
  | ["along", string]
  | ["off"]
  /** Their own car, when that was on the clock of the city, and the other one as they saw it then. */
  | ["hit", string, ...Moving, when: number, ...Moving]
  /** What their car did to the speed of one that another player drives, since the last time. */
  | ["ram", string, dvx: number, dvy: number, dspin: number, hard: number]
  | ["pull", string]
  | ["shove", string, vx: number, vy: number]
  /** Ran into a tram, and what that did to it. */
  | ["batter", string, much: number]
  | ["run", number, vx: number, vy: number, blow: boolean | null]
  | ["push", number, vx: number, vy: number, soft: boolean]
  | ["smash" | "cart" | "panel", string, vx: number, vy: number]
  | ["kindle", x: number, y: number]
  | ["glass", string, x: number, y: number, vx: number, vy: number]
  | ["drop"]
  | ["hook", number]
  | ["sell"]
  | ["pay" | "spend" | "lose", number]
  /** They want this step of an upgrade, by its place in `UPS`. */
  | ["better", up: number, step: number]
  /** They want something with a place in the garage, by its place in `DEALS`. `stock`: which car, for who buys. */
  | ["garage", place: number, deal: number, stock: number]
  | ["bank"]
  | ["bag", x: number, y: number, lost: boolean]
  | ["grab", number]
  | ["mend", string]
  /** They pull this container open, that floats beside their boat. */
  | ["unbox", string]
  /** They step on this boat, that lay at its pier: it stays tied up there. */
  | ["boards", string]
  | ["look", top: Rgb | null, hair: Rgb | null, legs: Rgb | null]
  | ["help" | "rob", string]
  | ["punch", number, much: number, vx: number, vy: number, hurts: boolean]
  | ["dent" | "strike", string, much: number, vx: number, vy: number]
  /** Three numbers for every bullet that goes through it: see `Line` in `play/seats.ts`. */
  | ["seat", string, lines: number[]]
  | ["launch", arm: number, x: number, y: number, h: number, dir: number, far: number]
  | ["torch", number, dx: number, dy: number]
  | ["light", string]
  | ["scald", string, much: number]
  | ["yield" | "caught"]
  | ["wanted", heat: number]
  /** Bullets that went into the police helicopter. */
  | ["air", much: number]
  | ["paint", string, Rgb]
  | ["sit", shop: number, place: number, stool: number]
  | ["rise" | "cough"]
  | ["job", what: number, on: boolean]
  /** What they want with a boat race, by its number in `RACE_ASKS`. */
  | ["race", what: number]
  /** A boat that they let go (-1), tied up (0), or left there at an anchor with so many metres of rope. */
  | ["moor", string, rope: number, x: number, y: number]
  | ["gate", shop: number]
  | ["door", shop: number, room: number, kicked: boolean]
  | ["search", shop: number, room: number]
  /** They put this thing out of a yard on that truck. */
  | ["stock", thing: string, car: string]
  /** `stall`: which shop of that floor of a mall, or -1. */
  | ["holdup", shop: number, stall: number]
  /** They let go of the till. Of a hundred: how much of it is in their bag. */
  | ["till", part: number]
  /** Their car landed, after so many tenths of a second in the air. */
  | ["jump", tenths: number]
  | ["bet", what: number, much: number]
  /** They threw the dice at their table, or swung the wheel: which time it is, and how. See `handOf` in `casino/dice.ts` and `wheel.ts`. */
  | ["dice", n: number, hand: readonly number[]]
  | [
      ...["inside", shop: number, n: number, much: number],
      /** `who`: what kind of person that is, because only the pages know who is in there. See `CREW`. */
      ...[vx: number, vy: number, hurts: boolean, burns: boolean, who: string],
    ]
  /** Somebody went out of a door of this shop, as this page saw it: see `Leaver`. */
  | ["leaves", shop: number, door: number, who: number, trip: number, haste: number]
  /** This life is over, by its place in `ENDS`. */
  | ["end", how: number]
  /** They opened the app with what they did in all their lives. */
  | ["stats"];

export interface Controls {
  /** Null: this device is not in the city yet. */
  p: Pose | null;
  w: Wheels | null;
  /** Null: they work no crane, and nothing is on their forks. */
  k: Rig | null;
  /** What they have to hit and shoot with, and how many bullets. Null: this device does not know yet. */
  g: Gear | null;
  /** This device needs the file of the city: see `levels.ts`. */
  want: boolean;
  /** With Random: which city this device is in, counted from 1. Left out: the first. */
  city?: number;
  /** Metres from the middle of their screen to its sides, so the town lives where they look. */
  see: [number, number];
  /** Only on the deck of a ferry: the moment that `p` and `w` are about, because in the time that a message takes it goes on. */
  at?: number;
  /** The number of the first of `r`, counted from 1. All that the town has not confirmed yet. */
  n: number;
  r: Report[];
}
export const NEUTRAL: Controls = {
  ...{ p: null, w: null, k: null, g: null, want: false },
  ...{ see: [60, 40], n: 1, r: [] },
};
/** More than this is never waiting: older ones would be about a town that moved on. */
export const MOST_REPORTS = 60;
/** The most bullets of one shot that can go through the same car. */
export const MOST_LINES = 12;

const fine = (v: number) => Math.round(v * 1000) / 1000;
/** Three decimals are a millimetre. More only costs bytes. */
export function packControls(c: Controls): Controls {
  const { p, w, k, see, n, r } = c;
  const slim = <T extends object>(o: T): T =>
    Object.fromEntries(
      Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? fine(v) : v]),
    ) as T;
  return {
    p: p && slim(p),
    w: w && { ...slim(w), trailer: w.trailer && slim(w.trailer) },
    k: k && { ...slim(k), load: k.load && slim(k.load) },
    g: c.g,
    want: c.want,
    see: [Math.round(see[0]), Math.round(see[1])],
    ...(c.at === undefined ? {} : { at: fine(c.at) }),
    n,
    r: r.map((one) => one.map((v) => (typeof v === "number" ? fine(v) : v)) as Report),
  };
}

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === "object" && v !== null && !Array.isArray(v);
/** Kilometres from the middle of the map that anything can be, and the fastest anything goes. */
const [FAR, FAST] = [100_000, 200];
const num = (v: unknown, most: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= most;
const word = (v: unknown, most = 64): v is string => typeof v === "string" && v.length <= most;
const flag = (v: unknown): v is boolean => typeof v === "boolean";
/** Of a hundred. */
const part = (v: unknown): v is number => num(v, 100) && v >= 0;
const byte = (v: unknown): v is number => num(v, 255) && Number.isInteger(v) && v >= 0;
/** A newer page can know more weapons than this one, but not hundreds. */
export const isGear = (v: unknown): v is Gear =>
  Array.isArray(v) &&
  v.length <= 32 &&
  v.every((n) => num(n, 9999) && Number.isInteger(n) && n >= NONE);
const isRgb = (v: unknown): v is Rgb =>
  Array.isArray(v) && v.length === 3 && v.every((c) => num(c, 255) && c >= 0);

function readPose(v: unknown): Pose | null {
  if (!isBag(v)) return null;
  const { x, y, h, z, dir, v: speed, state, shop, burns, sprays, helmet } = v;
  if (!num(x, FAR) || !num(y, FAR) || !num(h, 200) || !num(z, 200)) return null;
  if (!num(dir, 1000) || !num(speed, FAST) || !num(shop, 0xffffffff)) return null;
  if (!POSES.includes(state as PoseState)) return null;
  if (!flag(burns) || !flag(sprays) || !flag(helmet)) return null;
  const { health, armour, left, arm, blows, sound } = v;
  if (!part(health) || !part(armour) || !part(left)) return null;
  if (!byte(arm) || !byte(blows) || !byte(sound)) return null;
  const own = { burns, sprays, helmet, health, armour, left, arm, blows, sound };
  return { x, y, h, z, dir, v: speed, state: state as PoseState, shop, ...own };
}
function readWheels(v: unknown): Wheels | null {
  if (!isBag(v)) return null;
  const { ref, x, y, dir, vx, vy, spin, h, vh, steer, braking, burst, damage, mends } = v;
  const { arm, trailer: t, dim } = v;
  if (!word(ref) || !num(x, FAR) || !num(y, FAR) || !num(dir, 10_000)) return null;
  if (!num(vx, FAST) || !num(vy, FAST) || !num(spin, 60) || !num(h, 200)) return null;
  if (!num(vh, FAST) || !num(steer, 10) || !flag(braking) || !flag(burst)) return null;
  if (!flag(dim)) return null;
  if (!num(damage, 100) || damage < 0 || !num(mends, 255)) return null;
  if (!(arm === null || num(arm, 10))) return null;
  let trailer: Wheels["trailer"] = null;
  if (t !== null) {
    if (!isBag(t) || !num(t.x, FAR) || !num(t.y, FAR) || !num(t.dir, 10_000)) return null;
    trailer = { x: t.x, y: t.y, dir: t.dir };
  }
  const tilt = v.tilt === null ? null : readTilt(v.tilt);
  if (tilt === undefined) return null;
  const own = { ref, x, y, dir, vx, vy, spin, h, vh, steer };
  return { ...own, braking, burst, dim, damage, mends, tilt, arm, trailer };
}
/** From one byte back to a part of one. */
const ofOne = (v: number) => v / 127;
/** Four numbers that together are one turn in space. Undefined: they are not. */
function readTilt(v: unknown): Turned | undefined {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => num(n, 1.1))) return undefined;
  const [a, b, c, d] = v as Turned;
  const long = Math.hypot(a, b, c, d);
  return long > 0.5 ? [a / long, b / long, c / long, d / long] : undefined;
}

function readRig(v: unknown): Rig | null {
  if (!isBag(v)) return null;
  const { crane, turn, out, high, x, y, load } = v;
  if (!word(crane) || !num(turn, 10_000) || !num(out, 100) || !num(high, 200)) return null;
  if (!num(x, FAR) || !num(y, FAR)) return null;
  const own = { crane, turn, out, high, x, y };
  if (load === null) return { ...own, load };
  if (!isBag(load)) return null;
  const { ref, x: lx, y: ly, h, dir, vx, vy } = load;
  if (!word(ref) || !num(lx, FAR) || !num(ly, FAR) || !num(h, 200)) return null;
  if (!num(dir, 10_000) || !num(vx, FAST) || !num(vy, FAST)) return null;
  return { ...own, load: { ref, x: lx, y: ly, h, dir, vx, vy } };
}

const at = (v: unknown) => num(v, FAR);
const speed = (v: unknown) => num(v, FAST);
const turn = (v: unknown) => num(v, 10_000);
const MOVING = [at, at, turn, speed, speed, (v: unknown) => num(v, 60)];
const handle = (v: unknown) => num(v, 65535) && Number.isInteger(v) && v >= 0;
const money = (v: unknown) => num(v, 1e7) && Number.isInteger(v) && v >= 0;
const paint = (v: unknown) => v === null || isRgb(v);
const text = (v: unknown) => word(v);
/** What every kind of report looks like after its name. */
const SHAPES: Record<Report[0], readonly ((v: unknown) => boolean)[]> = {
  in: [text],
  out: [...MOVING, (v) => num(v, 200), (v) => num(v, 100) && v >= 0, flag],
  along: [text],
  off: [],
  hit: [text, ...MOVING, (v) => num(v, 1e9), ...MOVING],
  ram: [text, speed, speed, (v) => num(v, 40), speed],
  pull: [text],
  shove: [text, speed, speed],
  batter: [text, (v) => num(v, 100) && v >= 0],
  run: [handle, speed, speed, (v) => v === null || flag(v)],
  push: [handle, speed, speed, flag],
  smash: [text, speed, speed],
  cart: [text, speed, speed],
  panel: [text, speed, speed],
  drop: [],
  hook: [handle],
  sell: [],
  pay: [money],
  spend: [money],
  better: [
    (v) => handle(v) && UPS[v as number] !== undefined,
    (v) => handle(v) && Number(v) <= STEPS,
  ],
  garage: [
    (v) => handle(v) && Number(v) < PLACES,
    (v) => handle(v) && DEALS[v as number] !== undefined,
    (v) => handle(v) && STOCK[v as number] !== undefined,
  ],
  lose: [money],
  bank: [],
  bag: [at, at, flag],
  grab: [handle],
  rob: [(v) => word(v, 80)],
  glass: [
    (v) => word(v) && /^(?:glass|front|wall|stuff|bite):[\w:-]+$/.test(v),
    ...[at, at, speed, speed],
  ],
  mend: [text],
  unbox: [text],
  boards: [text],
  look: [paint, paint, paint],
  help: [(v) => word(v, 80)],
  punch: [handle, part, speed, speed, flag],
  dent: [text, part, speed, speed],
  seat: [
    text,
    (v) =>
      Array.isArray(v) &&
      v.length % 3 === 0 &&
      v.length <= MOST_LINES * 3 &&
      v.every((n) => num(n, 200)),
  ],
  strike: [(v) => word(v, 80), part, speed, speed],
  launch: [byte, at, at, (v) => num(v, 200), turn, part],
  torch: [handle, speed, speed],
  light: [text],
  kindle: [at, at],
  scald: [(v) => word(v, 80), part],
  yield: [],
  caught: [],
  wanted: [(v) => num(v, MOST_HEAT) && Number.isInteger(v) && v >= 1],
  air: [part],
  paint: [text, isRgb],
  sit: [(v) => num(v, 0xffffffff), handle, byte],
  rise: [],
  cough: [],
  job: [byte, flag],
  race: [byte],
  moor: [word, (v) => num(v, 100), (v) => num(v, FAR), (v) => num(v, FAR)],
  gate: [(v) => num(v, 0xffffffff)],
  door: [(v) => num(v, 0xffffffff), handle, flag],
  search: [(v) => num(v, 0xffffffff), handle],
  stock: [text, text],
  holdup: [(v) => num(v, 0xffffffff), (v) => num(v, 500) && Number.isInteger(v) && Number(v) >= -1],
  till: [part],
  jump: [part],
  bet: [byte, money],
  // Whether anybody can throw like that is for the table to say.
  dice: [
    (v) => num(v, 1e9) && Number.isInteger(v) && v >= 1,
    (v) => Array.isArray(v) && v.length <= 7 && v.every((n) => num(n, 2 ** 31)),
  ],
  inside: [(v) => num(v, 0xffffffff), handle, part, speed, speed, flag, flag, text],
  leaves: [
    ...[(v: unknown) => num(v, 0xffffffff), (v: unknown) => handle(v) && Number(v) < 64],
    ...[(v: unknown) => num(v, 500) && Number.isInteger(v)],
    ...[(v: unknown) => num(v, 1e7) && Number.isInteger(v)],
    (v) => handle(v) && HASTES[v as number] !== undefined,
  ],
  end: [(v) => handle(v) && ENDS[v as number] !== undefined],
  stats: [],
};
function isReport(v: unknown): v is Report {
  if (!Array.isArray(v) || !word(v[0]) || !Object.hasOwn(SHAPES, v[0])) return false;
  const shape = SHAPES[v[0] as Report[0]];
  return v.length === shape.length + 1 && shape.every((fits, i) => fits(v[i + 1]));
}

/** What a page sent, or null when anything about it is wrong. */
export function parseControls(raw: unknown): Controls | null {
  if (!isBag(raw)) return null;
  const { p, w, k, see, n, r } = raw;
  const pose = p === null ? null : readPose(p);
  if (p !== null && !pose) return null;
  const wheels = w === null ? null : readWheels(w);
  if (w !== null && !wheels) return null;
  const rig = k === null ? null : readRig(k);
  if (k !== null && !rig) return null;
  if (!Array.isArray(see) || see.length !== 2 || !see.every((v) => num(v, 5000) && v >= 0)) {
    return null;
  }
  if (!num(n, 1e9) || !Number.isInteger(n) || n < 1) return null;
  if (!Array.isArray(r) || r.length > MOST_REPORTS || !r.every(isReport)) return null;
  const g = raw.g ?? null;
  if (g !== null && !isGear(g)) return null;
  const { city } = raw;
  if (city !== undefined && (!num(city, 1e6) || !Number.isInteger(city))) return null;
  const { at } = raw;
  if (at !== undefined && !num(at, 1e9)) return null;
  const own = { p: pose, w: wheels, k: rig, g, want: raw.want === true };
  const where = { ...(city === undefined ? {} : { city }), ...(at === undefined ? {} : { at }) };
  return { ...own, ...where, see: [see[0] as number, see[1] as number], n, r };
}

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
    w.u8((s.burns ? 1 : 0) | (s.sprays ? 2 : 0) | has);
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
    out.push({ x, y, h, z, dir, v, state, car, shop, ...own, ...how });
  }
  return out;
}

// --- Down: what is close to one player ---

/** Everything that drives, by number. */
export { FLEET };

const FLEET_AT = new Map(FLEET.map((v, i) => [v.name, i]));
const TRAILER_NAMES = Object.keys(TRAILERS) as TrailerName[];
const KINDS: Kind[] = [
  ...FOLK,
  ...Object.values(ALLEY_FOLK),
  ...Object.values(YARD_FOLK),
  ...Object.values(CREW),
];
const HEADS: Head[] = [
  ...(["hair", "long", "bun", "bald", "cap", "sunhat", "hardhat", "beanie"] as const),
  ...(["chef", "helmet", "party", "band", "hood", "drivercap"] as const),
  ...(["firehelmet", "patrolcap", "fbicap", "armyhelmet", "medichelmet", "ghillie"] as const),
];
/** A medic who kneels is one that works, but looks different. */
const STATES = [
  ...(["walk", "stand", "wait", "cross", "dodge", "flee", "fly", "lie", "back", "work"] as const),
  ...(["kneel", "fight", "call"] as const),
] as const;
export type FolkState = State | "kneel";

export interface CarLook {
  vehicle: number;
  colour: Rgb;
  dice: number;
  trailer: TrailerName | null;
}
/** Something in the traffic. `line`: a tram or bus of the timetable, which keeps to its own way. */
export interface NearBody {
  id: number;
  x: number;
  y: number;
  h: number;
  dir: number;
  /** For a lorry with a trailer: where the trailer looks. */
  tail: number;
  v: number;
  braking: boolean;
  siren: boolean;
  line: { service: number; number: number; leg: number; at: number } | null;
  look: CarLook | null;
}
export interface NearWalker {
  id: number;
  x: number;
  y: number;
  z: number;
  low: number;
  dir: number;
  v: number;
  state: FolkState;
  /** They stay down. For who fights: another one than before means another blow. */
  hurt: boolean;
  burns: boolean;
  look: { look: Look; hangs: boolean } | null;
}
/** How a boat is held: not at all, tied up, or at anchor. */
const HELD = [null, "tie", "anchor"] as const;
type Held = (typeof HELD)[number];
export interface NearCar {
  id: number;
  x: number;
  y: number;
  h: number;
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  damage: number;
  /** How often it got better, up to 255 and then from 0 again. */
  mends: number;
  /** How it is turned in space: on its roof, or in the air. Null: it stands straight. */
  tilt: Turned | null;
  braking: boolean;
  /** It burns, and explodes in a moment. */
  fuse: boolean;
  doused: boolean;
  /** In the hands of somebody else, such as a buyer. */
  held: boolean;
  /** It drove over spikes. */
  flat: boolean;
  /** Its nitro burns. */
  burst: boolean;
  /** Whoever drives it turned its lamps off. */
  dim: boolean;
  /** How far its turret or its arm is turned. Null: it has none, or it hangs still. */
  arm: number | null;
  /** That turret holds still, because a shell comes. */
  locks: boolean;
  /** How many stolen supplies lie on it. */
  load: number;
  /** An officer sits in it, and whether its lights are on. */
  police: "off" | "on" | null;
  /** Which player drives it, or null. */
  driver: number | null;
  /** How many players sit in it beside the driver. Only told when somebody drives it. */
  along: number;
  trailer: { x: number; y: number; dir: number } | null;
  /** `was`: what it came from, as a number, so who hit it knows it again. */
  look: (CarLook & { was: number; aboard: number; mates: number; moor: Held }) | null;
}
export interface NearTrailer {
  id: number;
  kind: TrailerName;
  x: number;
  y: number;
  dir: number;
}
/** A part of a pier that floats: see `play/rafts.ts`. */
export interface NearRaft {
  id: number;
  x: number;
  y: number;
  dir: number;
  vx: number;
  vy: number;
  spin: number;
  /** What it is made of, only told when that is new: another stamp for everything it ever was, and the names of its pieces. */
  look: { stamp: number; keys: string[] } | null;
}
/** Oil on the sea: see `play/oil.ts`. It only comes when something about it is new, and again every few seconds. */
export type NearOil = Pick<Patch, "id" | "x" | "y" | "wide" | "old" | "lit" | "burns">;
/** A crane that somebody works by hand. */
export interface NearCrane {
  key: string;
  /** It is the player who hears this. */
  mine: boolean;
  turn: number;
  out: number;
  high: number;
}
export interface Near {
  /** The last report of this player that the town handled. */
  ack: number;
  money: number;
  /** How they were when the town last heard. Only a page that just came in needs it. */
  health: number;
  armour: number;
  /** How often somebody helped them up, up to 255 and then from 0 again. */
  helped: number;
  /** Who roams free still has to say at which safehouse they come in. */
  asks: boolean;
  /** What they had to hit and shoot with. Also only for a page that just came in. */
  gear: Gear;
  /** What they had made better about themselves. */
  ups: OwnSteps;
  /** What they know about the police, and how often they were brought to a station, up to 255 and then from 0 again. */
  law: Law;
  jails: number;
  /**
   * The car the town has them in, or 0: at the wheel, or beside who drives. And what the town has on their
   * hook or their forks.
   */
  car: number;
  along: number;
  load: number;
  x: number;
  y: number;
  bodies: NearBody[];
  walkers: NearWalker[];
  cars: NearCar[];
  trailers: NearTrailer[];
  /** They go so slowly that not every message says where they are. Null: this one does not. */
  rafts: NearRaft[] | null;
  oil: NearOil[];
  /** Trees that burn, and water on its way. */
  fires: { x: number; y: number; h: number; left: number; water: number }[];
  jets: { x: number; y: number; tx: number; ty: number }[];
  cranes: NearCrane[];
  /** Buses somebody drove off with, so their timetable does not count. */
  missing: { service: number; number: number }[];
  /** What lies on the street to pick up. */
  drops: Pick<Drop, "id" | "what" | "x" | "y" | "h">[];
  /** Fire on the street, or in the shop they are in. `mine`: the player who hears this threw it. */
  pools: (Pick<Pool, "x" | "y" | "h" | "left" | "wide" | "behind" | "out"> & { mine: boolean })[];
  /** Hoses of firefighters in a building, as far as they lie on the floor this player looks at. */
  hoses: readonly HoseLine[];
  /** Spikes on the road, and the bridges that are closed, wherever those are. */
  strips: Strip[];
  closed: Mouth[];
  /** All bags with cash, wherever they lie: for the maps and for Navigate. `mine`: of the player who hears this. */
  bags: readonly BagMark[];
  /** The police helicopter, when it is close enough to see or hear. */
  air: Flying | null;
  /** How it stands at the machine or the table they play at. */
  table: TableView | null;
  /** In a casino: what they see of who works there, and the shops they were thrown out of. */
  watched: Watched | null;
  barred: readonly number[];
  /** What they see of the job they are in, and the car that is locked because of it, or 0. */
  job: JobSight | null;
  locked: number;
  /** What they see of the boat race they are in, or that a friend asks them for. */
  race: RaceSight | null;
}

/** Half a decimetre is close enough for what goes as text. */
const short = (_: string, v: unknown) => (typeof v === "number" ? Math.round(v * 20) / 20 : v);
/** Metres to the unit on the wire: 2 centimetres, so 655 metres away still fits. */
const UNIT = 50;
/** A hose with more bends than this is only drawn from there on. */
const MOST_BENDS = 24;
/** A message is never longer than this, before it becomes text: the closest things come first. */
export const NEAR_MOST = 2_100;

/** A packed message, and how many of each list were in it: the furthest do not always fit. */
export interface Packed {
  text: string;
  cars: number;
  bodies: number;
  walkers: number;
  rafts: number;
  oil: number;
}
/** The pieces of a raft by the pier they come from: which rows and columns of that, one bit for each. */
function packPlanks(w: Writer, keys: readonly string[]) {
  const piers = new Map<string, [row: number, column: number][]>();
  for (const key of keys) {
    // `pier:island:path:row:column`: see `traffic/planks.ts`.
    const [, island, path, row, column] = key.split(":").map(Number);
    const name = `${island}:${path}`;
    const all = piers.get(name) ?? [];
    piers.set(name, all);
    all.push([row ?? 0, column ?? 0]);
  }
  w.u8(piers.size);
  for (const [name, all] of piers) {
    const [island = 0, path = 0] = name.split(":").map(Number);
    const first = Math.min(...all.map(([r]) => r));
    const rows = Math.max(...all.map(([r]) => r)) - first + 1;
    const columns = Math.max(...all.map(([, c]) => c)) + 1;
    w.u8(island);
    w.u16(path);
    for (const n of [first, rows, columns]) w.u8(n);
    const bits = new Uint8Array(Math.ceil((rows * columns) / 8));
    for (const [r, c] of all) {
      const at = (r - first) * columns + c;
      bits[at >> 3] = (bits[at >> 3] ?? 0) | (1 << (at & 7));
    }
    for (const b of bits) w.u8(b);
  }
}
function readPlanks(r: Reader): string[] {
  const out: string[] = [];
  for (let k = r.u8(); k > 0; k--) {
    const [island, path, first, rows, columns] = [r.u8(), r.u16(), r.u8(), r.u8(), r.u8()];
    const bits = Array.from({ length: Math.ceil((rows * columns) / 8) }, () => r.u8());
    for (let at = 0; at < rows * columns; at++) {
      if (((bits[at >> 3] ?? 0) & (1 << (at & 7))) === 0) continue;
      const [row, column] = [first + Math.floor(at / columns), at % columns];
      out.push(`pier:${island}:${path}:${row}:${column}`);
    }
  }
  return out;
}
/** A message while it is made, with what its pieces share: where this player is, and how much still fits. */
export class NearWriter extends Writer {
  /** Everything close to this player is measured from here. */
  x = 0;
  y = 0;
  readonly packed: Packed = { text: "", cars: 0, bodies: 0, walkers: 0, rafts: 0, oil: 0 };
  constructor(readonly most: number) {
    super();
  }
  spot(x: number, y: number) {
    this.i16((x - this.x) * UNIT);
    this.i16((y - this.y) * UNIT);
  }
  /** As many as fit below `upTo` bytes. */
  list<T>(all: readonly T[], upTo: number, write: (one: T) => void): number {
    const count = this.length;
    this.u16(0);
    let n = 0;
    for (const one of all) {
      const before = this.length;
      write(one);
      if (this.length > upTo) {
        this.back(before);
        break;
      }
      n++;
    }
    this.patch16(count, n);
    return n;
  }
}
/** How they are and where, by what the town knows. It comes first: all the rest is measured from there. */
type Player =
  | ("ack" | "money" | "health" | "armour" | "helped" | "asks" | "gear" | "ups")
  | ("car" | "along" | "load" | "x" | "y");
function packPlayer(w: NearWriter, near: Pick<Near, Player>) {
  w.u32(near.ack);
  w.i32(near.money);
  w.u8(Math.ceil(near.health));
  w.u8(Math.ceil(near.armour));
  w.u8(near.helped);
  w.u8(near.asks ? 1 : 0);
  w.u8(near.gear.length);
  for (const n of near.gear) w.i16(n);
  w.u8(packOwn(near.ups));
  w.u16(near.car);
  w.u16(near.along);
  w.u16(near.load);
  w.i32(near.x * 100);
  w.i32(near.y * 100);
  [w.x, w.y] = [Math.round(near.x * 100) / 100, Math.round(near.y * 100) / 100];
}
function packLaw(w: NearWriter, near: Pick<Near, "law" | "jails">) {
  const { heat, seen, circle, grip, caller, known, cuffs } = near.law;
  w.u8(
    (heat & 7) |
      (seen ? 8 : 0) |
      (circle ? 16 : 0) |
      (caller ? 32 : 0) |
      (cuffs ? 64 : 0) |
      (known > 0 ? 128 : 0),
  );
  w.u8(near.jails);
  w.u8(Math.min(KNOWN, Math.ceil(near.law.looks)));
  // Nobody has hold of them and does not see them.
  if (heat > 0) w.u8((seen ? grip : near.law.hides) * 255);
  if (circle) {
    // It can be on the other side of the city, and a metre is close enough.
    w.i16(circle.x - w.x);
    w.i16(circle.y - w.y);
    w.u16(circle.r);
  }
  if (caller) {
    w.spot(caller.x, caller.y);
    w.u8(caller.left * 50);
  }
  if (known > 0) w.u8(Math.min(KNOWN, Math.ceil(known)));
}
function packTable(w: NearWriter, near: Pick<Near, "table">) {
  // Every game has another shape, and only who plays has one: so as text.
  w.string(near.table ? JSON.stringify(near.table) : "");
}
function packJob(w: NearWriter, near: Pick<Near, "job">) {
  w.string(near.job ? JSON.stringify(near.job, short) : "");
}
function packRace(w: NearWriter, near: Pick<Near, "race">) {
  w.string(near.race ? JSON.stringify(near.race) : "");
}
function packLocked(w: NearWriter, near: Pick<Near, "locked">) {
  w.u16(near.locked);
}
function packBarred(w: NearWriter, near: Pick<Near, "barred">) {
  w.u8(near.barred.length);
  for (const shop of near.barred.slice(0, 255)) w.u32(shop);
}
function packWatched(w: NearWriter, near: Pick<Near, "watched">) {
  const { nerves = 0, blind = false, card = null, told = false } = near.watched ?? {};
  // Two bits, three times one, and the card: 0 is behind no table, and 1 a table without a hidden one.
  w.u8((near.watched ? 1 : 0) | (blind ? 2 : 0) | (told ? 4 : 0) | (nerves << 3));
  if (near.watched) w.u8(card === null ? 0 : card + 2);
}
/** One byte says which of the two there are, so they stay together. */
function packAfloat(w: NearWriter, near: Pick<Near, "rafts" | "oil">) {
  // Whoever stands on one falls in the water without it, so they come first.
  w.u8((near.rafts ? 1 : 0) | (near.oil.length > 0 ? 2 : 0));
  w.packed.rafts = !near.rafts
    ? 0
    : w.list(near.rafts, w.most * 0.3, (o) => {
        w.u16(o.id);
        w.u16(o.look?.stamp ?? 0);
        w.spot(o.x, o.y);
        w.turn16(o.dir);
        w.i16(o.vx * 100);
        w.i16(o.vy * 100);
        w.i16(o.spin * 1e4);
        if (o.look) packPlanks(w, o.look.keys);
      });
  w.packed.oil =
    near.oil.length === 0
      ? 0
      : w.list(near.oil, w.most * 0.37, (o) => {
          w.u16(o.id);
          w.spot(o.x, o.y);
          w.u8(o.wide * 10);
          w.u8(o.old * 10);
          // 0 does not burn yet.
          w.u16(o.lit < 0 ? 0 : 1 + Math.round(o.lit * 10));
          w.u16(Math.round(o.burns * 10));
        });
}
function packCars(w: NearWriter, near: Pick<Near, "cars">) {
  w.packed.cars = w.list(near.cars, w.most * 0.45, (c) => {
    const still = c.vx === 0 && c.vy === 0 && c.spin === 0;
    w.u16(c.id);
    w.u8(
      (c.look ? 1 : 0) |
        (c.trailer ? 2 : 0) |
        (c.fuse ? 4 : 0) |
        (c.doused ? 8 : 0) |
        (c.held ? 16 : 0) |
        (c.driver !== null ? 32 : 0) |
        (c.braking ? 64 : 0) |
        (still ? 128 : 0),
    );
    w.spot(c.x, c.y);
    w.i16(c.h * 100);
    w.turn16(c.dir);
    w.u8(c.damage * 2.55);
    w.u8(c.mends & 255);
    const law = (c.police ? 2 : 0) | (c.police === "on" ? 4 : 0);
    const turret = (c.arm !== null ? 32 : 0) | (c.locks ? 64 : 0);
    const load = c.load > 0 ? 128 : 0;
    w.u8((c.tilt ? 1 : 0) | law | (c.flat ? 8 : 0) | (c.burst ? 16 : 0) | turret | load);
    for (const part of c.tilt ?? []) w.i8(Math.round(part * 127));
    if (c.arm !== null) w.turn16(c.arm);
    if (load) w.u8(c.load);
    if (!still) {
      w.i16(c.vx * 100);
      w.i16(c.vy * 100);
      w.i8(c.spin * 12);
    }
    // At most eight play, so there is a bit left beside the number of whoever drives it.
    if (c.driver !== null) w.u8(c.driver | (c.dim ? 8 : 0) | (c.along << 4));
    if (c.trailer) {
      w.spot(c.trailer.x, c.trailer.y);
      w.turn16(c.trailer.dir);
    }
    if (!c.look) return;
    carLook(w, c.look);
    w.u32(c.look.was);
    w.u8(c.look.aboard);
    w.u8(c.look.mates);
    w.u8(HELD.indexOf(c.look.moor));
  });
}
function packTrailers(w: NearWriter, near: Pick<Near, "trailers">) {
  w.list(near.trailers, w.most * 0.5, (t) => {
    w.u16(t.id);
    w.u8(TRAILER_NAMES.indexOf(t.kind));
    w.spot(t.x, t.y);
    w.turn16(t.dir);
  });
}
function packFires(w: NearWriter, near: Pick<Near, "fires">) {
  w.list(near.fires, w.most * 0.54, (f) => {
    w.spot(f.x, f.y);
    w.i8(f.h * 10);
    w.u8(f.left);
    w.u8(f.water * 20);
  });
}
function packJets(w: NearWriter, near: Pick<Near, "jets">) {
  w.list(near.jets, w.most * 0.57, (j) => {
    w.spot(j.x, j.y);
    w.spot(j.tx, j.ty);
  });
}
function packCranes(w: NearWriter, near: Pick<Near, "cranes">) {
  w.list(near.cranes, w.most * 0.6, (c) => {
    // `spot:island:number`: see `Machine.key`.
    const [, island, spot_] = c.key.split(":").map(Number);
    w.u8((c.mine ? 128 : 0) | (island ?? 0));
    w.u32(spot_ ?? 0);
    w.turn16(c.turn);
    w.i16(c.out * 100);
    w.i16(c.high * 100);
  });
}
function packMissing(w: NearWriter, near: Pick<Near, "missing">) {
  w.list(near.missing, w.most * 0.61, (m) => {
    w.u8(m.service);
    w.u8(m.number);
  });
}
function packDrops(w: NearWriter, near: Pick<Near, "drops">) {
  w.list(near.drops, w.most * 0.65, (d) => {
    w.u16(d.id);
    w.u8(FINDS.indexOf(d.what));
    w.spot(d.x, d.y);
    // The deepest line of the metro lies more than thirty metres down.
    w.i16(d.h * 100);
  });
}
function packPools(w: NearWriter, near: Pick<Near, "pools">) {
  w.list(near.pools, w.most * 0.69, (p) => {
    w.spot(p.x, p.y);
    w.i16(p.h * 100);
    if (p.behind) {
      w.turn8(p.out ?? 0);
      w.u8(128 | OUTSIDE.indexOf(p.behind));
      return;
    }
    // Seven bits are enough for 7 seconds.
    w.u8(Math.min(127, Math.round(p.left * 18)) | (p.mine ? 128 : 0));
    w.u8(Math.min(127, Math.round(p.wide * 20)));
  });
}
function packHoses(w: NearWriter, near: Pick<Near, "hoses">) {
  w.list(near.hoses, w.most * 0.7, ({ line, spray }) => {
    // The end in their hands is the one that matters.
    const shown = line.slice(-MOST_BENDS);
    w.u8(shown.length | (spray ? 128 : 0));
    for (const p of shown) w.spot(p.x, p.y);
    if (spray) w.spot(spray.x, spray.y);
  });
}
function packStrips(w: NearWriter, near: Pick<Near, "strips">) {
  w.list(near.strips, w.most * 0.7, (o) => {
    w.u8(o.id & 255);
    w.spot(o.x, o.y);
    w.turn16(o.dir);
    w.u8((Math.min(127, Math.round(o.long * 4)) & 127) | (o.out ? 128 : 0));
  });
}
function packClosed(w: NearWriter, near: Pick<Near, "closed">) {
  w.list(near.closed, w.most * 0.72, (m) => {
    // To the metre: it can be a kilometre away, and it is for the map.
    w.i16(m.x - w.x);
    w.i16(m.y - w.y);
    w.turn16(Math.atan2(m.dy, m.dx));
    w.u8(m.half * 10);
  });
}
function packBags(w: NearWriter, near: Pick<Near, "bags">) {
  // To the metre as well. Even the most there can be take 400 bytes.
  w.list(near.bags, w.most * 0.8, (b) => {
    w.u16(b.id);
    w.i16(b.x - w.x);
    w.i16(b.y - w.y);
    w.u32(Math.min(0x7fffffff, Math.round(b.much)) * 2 + (b.mine ? 1 : 0));
  });
}
function packAir(w: NearWriter, near: Pick<Near, "air">) {
  const { air } = near;
  const gun = { off: 0, aims: 16, fires: 32 }[air?.gun ?? "off"];
  w.u8(air ? 1 | (air.sees ? 2 : 0) | (air.falls ? 4 : 0) | (air.army ? 8 : 0) | gun : 0);
  if (air) {
    w.spot(air.x, air.y);
    w.spot(air.lx, air.ly);
    w.u8(air.h * 10);
    w.turn16(air.dir);
    w.u8(air.whole * 255);
    if (gun > 0) w.spot(air.gx, air.gy);
  }
}
function packBodies(w: NearWriter, near: Pick<Near, "bodies">) {
  w.packed.bodies = w.list(near.bodies, w.most * 0.82, (b) => {
    w.u16(b.id);
    const high = Math.abs(b.h) > 0.04;
    w.u8(
      (b.look ? 1 : 0) |
        (b.line ? 2 : 0) |
        (b.braking ? 4 : 0) |
        (b.siren ? 8 : 0) |
        (high ? 16 : 0) |
        (b.tail !== b.dir ? 32 : 0),
    );
    w.u8(b.v * 5);
    if (b.line) {
      w.u8(b.line.service);
      w.u8(b.line.number);
      w.u8(b.line.leg);
      w.i32(b.line.at * 100);
    }
    w.spot(b.x, b.y);
    w.turn16(b.dir);
    if (high) w.i16(b.h * 100);
    if (b.tail !== b.dir) w.turn16(b.tail);
    if (b.look) carLook(w, b.look);
  });
}
function packWalkers(w: NearWriter, near: Pick<Near, "walkers">) {
  w.packed.walkers = w.list(near.walkers, w.most, (p) => {
    w.u16(p.id);
    const high = p.z > 0.02 || Math.abs(p.low) > 0.05;
    w.u8(
      STATES.indexOf(p.state) |
        (p.look ? 16 : 0) |
        (p.hurt ? 32 : 0) |
        (p.burns ? 64 : 0) |
        (high ? 128 : 0),
    );
    w.spot(p.x, p.y);
    w.turn8(p.dir);
    w.u8(p.v * 10);
    if (high) {
      w.u8(p.z * 20);
      w.i8(p.low * 10);
    }
    if (p.look) folkLook(w, p.look.look, p.look.hangs);
  });
}
/** The pieces, by name. In which order they go: `parts.ts`. */
const PACKS = {
  ...{ player: packPlayer, law: packLaw, table: packTable, job: packJob, race: packRace },
  ...{ locked: packLocked, barred: packBarred, watched: packWatched, afloat: packAfloat },
  ...{ cars: packCars, trailers: packTrailers, fires: packFires, jets: packJets },
  ...{ cranes: packCranes, missing: packMissing, drops: packDrops, pools: packPools },
  ...{ hoses: packHoses, strips: packStrips, closed: packClosed, bags: packBags, air: packAir },
  ...{ bodies: packBodies, walkers: packWalkers },
};
export type Pieces = typeof PACKS;
/** All of them in the order of the list. Once, because everybody gets 15 messages a second. */
const PACKING = PARTS.map((part) => ("today" in part ? PACKS[part.today] : part.pack.bind(part)));
export function packNear(near: Near, most = NEAR_MOST): Packed {
  const w = new NearWriter(most);
  for (const pack of PACKING) pack(w, near);
  w.packed.text = w.text();
  return w.packed;
}
/** Whether a count that starts again at 0 after 255 is newer than another one. */
export const isNewer = (a: number, b: number): boolean => {
  const more = (a - b) & 255;
  return more > 0 && more < 128;
};

function carLook(w: Writer, l: CarLook) {
  w.u8(l.vehicle);
  w.colour(l.colour);
  w.u8(l.dice * 255);
  w.u8(l.trailer ? TRAILER_NAMES.indexOf(l.trailer) + 1 : 0);
}
function readCarLook(r: Reader): CarLook {
  const [vehicle, colour, dice, t] = [r.u8(), r.colour(), r.u8() / 255, r.u8()];
  return {
    vehicle: FLEET[vehicle] ? vehicle : 0,
    colour,
    dice,
    trailer: TRAILER_NAMES[t - 1] ?? null,
  };
}
const kindAt = new Map(KINDS.map((k, i) => [k, i]));
function folkLook(w: Writer, l: Look, hangs: boolean) {
  w.u8(kindAt.get(l.kind) ?? 0);
  for (const c of [l.skin, l.hair, l.top, l.legs, l.thing]) w.colour(c);
  w.u8(HEADS.indexOf(l.head) | (hangs ? 128 : 0) | (l.item !== l.kind.item ? 64 : 0));
  w.u8(l.size * 200);
  w.u8(l.dice * 255);
  if (l.item !== l.kind.item) w.u8(ITEMS.indexOf(l.item));
}
/** Everything somebody can carry, as the kinds of people have it. */
const ITEMS: Item[] = [...new Set<Item>(["none", "camera", ...KINDS.map((k) => k.item)])];
function readFolkLook(r: Reader): { look: Look; hangs: boolean } {
  const kind = KINDS[r.u8()] ?? (KINDS[0] as Kind);
  const [skin, hair, top, legs, thing] = [
    r.colour(),
    r.colour(),
    r.colour(),
    r.colour(),
    r.colour(),
  ];
  const bits = r.u8();
  const [size, dice] = [r.u8() / 200, r.u8() / 255];
  const item = (bits & 64) > 0 ? (ITEMS[r.u8()] ?? "none") : kind.item;
  const look = {
    kind,
    skin,
    hair,
    top,
    legs,
    thing,
    size,
    dice,
    item,
    head: HEADS[bits & 31] ?? "hair",
  };
  return { look, hangs: (bits & 128) > 0 };
}

/** A message while it is read. The same pieces in the same order, and each fills in what it is about. */
export class NearReader extends Reader {
  /** Where this player is. Everything close to them is measured from here. */
  x = 0;
  y = 0;
  spot(): [number, number] {
    return [this.x + this.i16() / UNIT, this.y + this.i16() / UNIT];
  }
  list<T>(read: () => T): T[] {
    return Array.from({ length: this.u16() }, read);
  }
}
function readPlayer(r: NearReader, near: Pick<Near, Player>) {
  [near.ack, near.money] = [r.u32(), r.i32()];
  [near.health, near.armour, near.helped] = [r.u8(), r.u8(), r.u8()];
  near.asks = r.u8() === 1;
  near.gear = Array.from({ length: r.u8() }, () => r.i16());
  near.ups = unpackOwn(r.u8());
  [near.car, near.along, near.load] = [r.u16(), r.u16(), r.u16()];
  near.x = r.x = r.i32() / 100;
  near.y = r.y = r.i32() / 100;
}
function readLaw(r: NearReader, near: Pick<Near, "law" | "jails">) {
  const bits = r.u8();
  near.jails = r.u8();
  const law: Law = { ...noLaw(), heat: bits & 7, seen: (bits & 8) > 0, cuffs: (bits & 64) > 0 };
  law.looks = r.u8();
  if (law.heat > 0) law[law.seen ? "grip" : "hides"] = r.u8() / 255;
  if (bits & 16) law.circle = { x: r.x + r.i16(), y: r.y + r.i16(), r: r.u16() };
  if (bits & 32) {
    const [cx, cy] = r.spot();
    law.caller = { x: cx, y: cy, left: r.u8() / 50 };
  }
  if (bits & 128) law.known = r.u8();
  near.law = law;
}
function readTable(r: NearReader, near: Pick<Near, "table">) {
  const played = r.string();
  near.table = played ? (JSON.parse(played) as TableView) : null;
}
function readJob(r: NearReader, near: Pick<Near, "job">) {
  const busy = r.string();
  near.job = busy ? (JSON.parse(busy) as JobSight) : null;
}
function readRace(r: NearReader, near: Pick<Near, "race">) {
  const races = r.string();
  near.race = races ? (JSON.parse(races) as RaceSight) : null;
}
function readLocked(r: NearReader, near: Pick<Near, "locked">) {
  near.locked = r.u16();
}
function readBarred(r: NearReader, near: Pick<Near, "barred">) {
  near.barred = Array.from({ length: r.u8() }, () => r.u32());
}
function readWatched(r: NearReader, near: Pick<Near, "watched">) {
  const eyes = r.u8();
  near.watched = null;
  if (eyes & 1) {
    const card = r.u8();
    const nerves = Math.min(2, (eyes >> 3) & 3) as Watched["nerves"];
    const what = { nerves, blind: (eyes & 2) > 0, told: (eyes & 4) > 0 };
    near.watched = { ...what, card: card === 0 ? null : card - 2 };
  }
}
function readAfloat(r: NearReader, near: Pick<Near, "rafts" | "oil">) {
  const float = (): NearRaft => {
    const [id, stamp] = [r.u16(), r.u16()];
    const [rx, ry] = r.spot();
    const [dir, vx, vy] = [r.turn16(), r.i16() / 100, r.i16() / 100];
    const spin = r.i16() / 1e4;
    const look = stamp > 0 ? { stamp, keys: readPlanks(r) } : null;
    return { id, x: rx, y: ry, dir, vx, vy, spin, look };
  };
  const swims = r.u8();
  near.rafts = swims & 1 ? r.list(float) : null;
  near.oil = !(swims & 2)
    ? []
    : r.list((): NearOil => {
        const id = r.u16();
        const [ox, oy] = r.spot();
        const [wide, old, lit, burns] = [r.u8() / 10, r.u8() / 10, r.u16(), r.u16() / 10];
        return { id, x: ox, y: oy, wide, old, lit: lit === 0 ? -1 : (lit - 1) / 10, burns };
      });
}
function readCars(r: NearReader, near: Pick<Near, "cars">) {
  near.cars = r.list((): NearCar => {
    const [id, bits] = [r.u16(), r.u8()];
    const has = (bit: number) => (bits & bit) > 0;
    const [cx, cy] = r.spot();
    const [h, dir, damage, mends] = [r.i16() / 100, r.turn16(), r.u8() / 2.55, r.u8()];
    const more = r.u8();
    const tilt =
      (more & 1) > 0 ? (readTilt([r.i8(), r.i8(), r.i8(), r.i8()].map(ofOne)) ?? null) : null;
    const turret = { arm: (more & 32) > 0 ? r.turn16() : null, locks: (more & 64) > 0 };
    const load = (more & 128) > 0 ? r.u8() : 0;
    const police = (more & 4) > 0 ? "on" : (more & 2) > 0 ? "off" : null;
    const still = has(128);
    const [vx, vy] = still ? [0, 0] : [r.i16() / 100, r.i16() / 100];
    const spin = still ? 0 : r.i8() / 12;
    const who = has(32) ? r.u8() : null;
    const dim = ((who ?? 0) & 8) > 0;
    const seats = { driver: who === null ? null : who & 7, dim, along: (who ?? 0) >> 4 };
    let trailer: NearCar["trailer"] = null;
    if (has(2)) {
      const [tx, ty] = r.spot();
      trailer = { x: tx, y: ty, dir: r.turn16() };
    }
    const crew = () => ({ was: r.u32(), aboard: r.u8(), mates: r.u8() });
    const look = has(1) ? { ...readCarLook(r), ...crew(), moor: HELD[r.u8()] ?? null } : null;
    const own = { mends, fuse: has(4), doused: has(8), held: has(16), braking: has(64) };
    const now = { h, dir, damage, vx, vy, spin, tilt, police, load } as const;
    const wheels = { flat: (more & 8) > 0, burst: (more & 16) > 0 };
    return { id, x: cx, y: cy, ...now, ...wheels, ...turret, ...seats, trailer, look, ...own };
  });
}
function readTrailers(r: NearReader, near: Pick<Near, "trailers">) {
  near.trailers = r.list((): NearTrailer => {
    const [id, kind] = [r.u16(), TRAILER_NAMES[r.u8()] ?? "box"];
    const [tx, ty] = r.spot();
    return { id, kind: kind as TrailerName, x: tx, y: ty, dir: r.turn16() };
  });
}
function readFires(r: NearReader, near: Pick<Near, "fires">) {
  near.fires = r.list(() => {
    const [fx, fy] = r.spot();
    return { x: fx, y: fy, h: r.i8() / 10, left: r.u8(), water: r.u8() / 20 };
  });
}
function readJets(r: NearReader, near: Pick<Near, "jets">) {
  near.jets = r.list(() => {
    const [[ax, ay], [tx, ty]] = [r.spot(), r.spot()];
    return { x: ax, y: ay, tx, ty };
  });
}
function readCranes(r: NearReader, near: Pick<Near, "cranes">) {
  near.cranes = r.list((): NearCrane => {
    const [bits, number] = [r.u8(), r.u32()];
    const [turn_, out, high] = [r.turn16(), r.i16() / 100, r.i16() / 100];
    const key = `spot:${bits & 127}:${number}`;
    return { key, mine: (bits & 128) > 0, turn: turn_, out, high };
  });
}
function readMissing(r: NearReader, near: Pick<Near, "missing">) {
  near.missing = r.list(() => ({ service: r.u8(), number: r.u8() }));
}
function readDrops(r: NearReader, near: Pick<Near, "drops">) {
  near.drops = r.list(() => {
    const [id, what] = [r.u16(), FINDS[r.u8()] ?? "crate"];
    const [dx, dy] = r.spot();
    return { id, what, x: dx, y: dy, h: r.i16() / 100 };
  });
}
function readPools(r: NearReader, near: Pick<Near, "pools">) {
  near.pools = r.list(() => {
    const [px, py] = r.spot();
    const [h, bits, more] = [r.i16() / 100, r.u8(), r.u8()];
    if (more > 127) {
      const [behind, out] = [OUTSIDE[more & 127] ?? "smoke", (bits / 256) * Math.PI * 2];
      return { x: px, y: py, h, left: 7, wide: 1, mine: false, behind, out };
    }
    return { x: px, y: py, h, left: (bits & 127) / 18, mine: bits > 127, wide: more / 20 };
  });
}
function readHoses(r: NearReader, near: Pick<Near, "hoses">) {
  near.hoses = r.list((): HoseLine => {
    const bits = r.u8();
    const at = () => {
      const [hx, hy] = r.spot();
      return { x: hx, y: hy };
    };
    const line = Array.from({ length: bits & 127 }, at);
    return { line, spray: bits > 127 ? at() : null };
  });
}
function readStrips(r: NearReader, near: Pick<Near, "strips">) {
  near.strips = r.list((): Strip => {
    const id = r.u8();
    const [sx, sy] = r.spot();
    const [dir, bits] = [r.turn16(), r.u8()];
    return { id, x: sx, y: sy, dir, long: (bits & 127) / 4, out: bits > 127 };
  });
}
function readClosed(r: NearReader, near: Pick<Near, "closed">) {
  near.closed = r.list((): Mouth => {
    const [mx, my, dir] = [r.x + r.i16(), r.y + r.i16(), r.turn16()];
    return { x: mx, y: my, dx: Math.cos(dir), dy: Math.sin(dir), half: r.u8() / 10 };
  });
}
function readBags(r: NearReader, near: Pick<Near, "bags">) {
  near.bags = r.list((): BagMark => {
    const [id, bx, by, much] = [r.u16(), r.x + r.i16(), r.y + r.i16(), r.u32()];
    return { id, x: bx, y: by, much: Math.floor(much / 2), mine: much % 2 === 1 };
  });
}
function readAir(r: NearReader, near: Pick<Near, "air">) {
  const up = r.u8();
  near.air = null;
  if (up > 0) {
    const [[ax, ay], [lx, ly]] = [r.spot(), r.spot()];
    const [h, dir, whole] = [r.u8() / 10, r.turn16(), r.u8() / 255];
    const gun = (up & 32) > 0 ? "fires" : (up & 16) > 0 ? "aims" : "off";
    const [gx, gy] = gun === "off" ? [lx, ly] : r.spot();
    const does = { sees: (up & 2) > 0, falls: (up & 4) > 0, army: (up & 8) > 0 };
    near.air = { x: ax, y: ay, lx, ly, h, dir, whole, ...does, gun, gx, gy };
  }
}
function readBodies(r: NearReader, near: Pick<Near, "bodies">) {
  near.bodies = r.list((): NearBody => {
    const [id, bits, v] = [r.u16(), r.u8(), r.u8() / 5];
    const has = (bit: number) => (bits & bit) > 0;
    const line = has(2)
      ? { service: r.u8(), number: r.u8(), leg: r.u8(), at: r.i32() / 100 }
      : null;
    const [bx, by] = r.spot();
    const dir = r.turn16();
    const h = has(16) ? r.i16() / 100 : 0;
    const tail = has(32) ? r.turn16() : dir;
    const look = has(1) ? readCarLook(r) : null;
    return { id, x: bx, y: by, h, dir, tail, v, line, look, braking: has(4), siren: has(8) };
  });
}
function readWalkers(r: NearReader, near: Pick<Near, "walkers">) {
  near.walkers = r.list((): NearWalker => {
    const [id, bits] = [r.u16(), r.u8()];
    const has = (bit: number) => (bits & bit) > 0;
    const [wx, wy] = r.spot();
    const [dir, v] = [r.turn8(), r.u8() / 10];
    const [z, low] = has(128) ? [r.u8() / 20, r.i8() / 10] : [0, 0];
    const look = has(16) ? readFolkLook(r) : null;
    const state = STATES[bits & 15] ?? "walk";
    return { id, x: wx, y: wy, z, low, dir, v, state, look, hurt: has(32), burns: has(64) };
  });
}
const READS = {
  ...{ player: readPlayer, law: readLaw, table: readTable, job: readJob, race: readRace },
  ...{ locked: readLocked, barred: readBarred, watched: readWatched, afloat: readAfloat },
  ...{ cars: readCars, trailers: readTrailers, fires: readFires, jets: readJets },
  ...{ cranes: readCranes, missing: readMissing, drops: readDrops, pools: readPools },
  ...{ hoses: readHoses, strips: readStrips, closed: readClosed, bags: readBags, air: readAir },
  ...{ bodies: readBodies, walkers: readWalkers },
} satisfies { [P in keyof Pieces]: (r: NearReader, near: Parameters<Pieces[P]>[1]) => void };
const READING = PARTS.map((part) => ("today" in part ? READS[part.today] : part.read.bind(part)));
/** Throws when the message is cut off. */
export function readNear(text: string): Near {
  const r = new NearReader(text);
  const near = { ...UNREAD };
  for (const read of READING) read(r, near);
  return near;
}
/** Every name of a message, so none is made while it is read: that is what takes time. */
const UNREAD: Near = {
  ...{ ack: 0, money: 0, health: 0, armour: 0, helped: 0, asks: false, gear: [] },
  ...{ ups: unpackOwn(0), law: noLaw(), jails: 0, table: null, watched: null, barred: [] },
  ...{ job: null, race: null, locked: 0, car: 0, along: 0, load: 0, x: 0, y: 0 },
  ...{ bodies: [], walkers: [], cars: [], trailers: [], rafts: null, oil: [] },
  ...{ fires: [], jets: [], pools: [], hoses: [], cranes: [], missing: [], drops: [] },
  ...{ strips: [], closed: [], bags: [], air: null },
};
// A piece that forgets one of its names leaves it like this. All messages have these together, so nobody may write in them.
for (const one of Object.values(UNREAD)) Object.freeze(one);

export const fleetAt = (name: string): number => FLEET_AT.get(name) ?? 0;

// --- Down: what happened ---

/**
 * The clock and the weather, when they are not what the map says: hours ahead, and the kind of weather or null. A cheat
 * does that, and every new day of the quota: it begins in the morning.
 */
export interface Mood {
  later: number;
  sky: string | null;
}
/** What everybody has to know about one player. */
export interface PlayerLook {
  name: string;
  top: Rgb | null;
  hair: Rgb | null;
  legs: Rgb | null;
}
/** How somebody looks, with the name of what kind of person that is. */
export interface Dressed {
  kind: string;
  look: Omit<Look, "kind">;
}
export const dressedAs = ({ kind, ...look }: Look): Dressed => ({ kind: kind.name, look });
/** And back again. Null: this page knows nobody like that. */
export function lookFrom({ kind, look }: Dressed): Look | null {
  const own = KINDS.find((k) => k.name === kind);
  return own ? { ...look, kind: own } : null;
}
/**
 * - see: something to look at. `by`: who made it, and saw it already. `of`: whose rocket it was.
 * - took: small things that are gone. `at`: how many went before the first of these.
 * - blow: `by` hit another player, and what that does is for the device of who was hit.
 * - burn: `by` set another player on fire. The same.
 * - shell: a rocket or a bottle is on its way. Every page lets it fly by itself. `car`: the one they shot it
 *   out of, or 0.
 * - inside: what a blow did to somebody in a shop, by their number there. boom: a rocket goes off in a shop.
 * - shot: somebody who does not play shoots. Only to look at.
 * - got: somebody picked something up. What it does is for their own device.
 *
 * `shop`: only for who is in there too.
 * - who: somebody joined, or looks different now. left: somebody is gone.
 * - rules: the owner put friendly fire on or off. mood: the clock or the weather is another one than it would be.
 * - run: how the days and the quota stand, whole, whenever anything about it changes. banked: who brought how much. jobs:
 *   the same for the jobs of the group.
 * - city: the map as the owner's device made it, and when its clock began.
 */
export type TownEvent =
  | { k: "see"; s: Sight; by?: string; car?: number; of?: string; shop?: number }
  | { k: "took"; at: number; keys: string[] }
  /** `how`: what it is called when it was the last bit for them. */
  | { k: "blow"; to: string; by: string; much: number; vx: number; vy: number; how: End }
  | { k: "burn"; to: string; by: string; much: number }
  | ({ k: "shell"; by: string; arm: number; far: number; shop: number; car: number } & Muzzle)
  | ({ k: "inside"; by: string; shop: number; n: number; down: boolean } & Shove)
  /** `size`: only of fireworks, which are smaller. */
  | { k: "boom"; by: string; shop: number; x: number; y: number; h: number; size?: number }
  /** Somebody drove into the car that `to` drives: what that did to its speed. `car`: the one that hit it. */
  | { k: "ram"; to: string; car: number; dvx: number; dvy: number; dspin: number; hard: number }
  | ({ k: "shot"; arm: number; shop?: number } & Muzzle)
  | { k: "got"; to: string; what: Find }
  | { k: "who"; id: string; p: PlayerLook }
  | { k: "left"; id: string }
  | { k: "rules"; friendly: boolean; wait: number }
  | { k: "run"; run: Run }
  | { k: "banked"; by: string; much: number }
  | { k: "jobs"; jobs: JobBoard }
  | { k: "garage"; garage: Garage }
  | { k: "wanted"; wanted: Wanted }
  /** The jobs of today of one player, whole, whenever anything about them changes. */
  | { k: "hits"; id: string; list: HitList }
  /** What just became of one of them. `hit`: as it was before that. */
  | { k: "hit"; to: string; hit: Hit; what: What }
  /** Somebody sold a car that was wanted today, for so much. */
  | { k: "wish"; by: string; name: string; much: number }
  /** Somebody begins to hold up a shop, or the one with this number on a floor of a mall. */
  | { k: "holdup"; by: string; shop: number; stall: number }
  /** And has so much out of its till. `name`: of that shop. */
  | { k: "till"; by: string; name: string; much: number }
  /** Somebody walks into a shop, by this door. `kind`: what kind of person, and the rest of how they look. */
  | ({ k: "caller"; shop: number; door: number; slot: number; trip: number } & Dressed)
  /** Everybody runs out of a shop, because of who is there. */
  | { k: "fled"; shop: number; x: number; y: number }
  /** What somebody found in a room of a hotel. */
  | ({ k: "haul"; to: string } & Haul)
  /** What damage just brought somebody, there, and how their combo stands. */
  | ({ k: "gain"; to: string; x: number; y: number } & Gain)
  /** What somebody did in the life that just ended, and what they did in all of them: for who opened that app. */
  | { k: "bill"; to: string; bill: Past }
  | { k: "stats"; to: string; stats: Stats }
  | ({ k: "mood" } & Mood)
  | ({ k: "city" } & Whereabouts);
/** Which city it is, as every device has to know it. With Random it is another one after a night. */
export interface Whereabouts {
  /**
   * The map as a link of the map page: all its settings, so every device makes the same one. Empty until the
   * owner's device made it: only there the seed is thrown.
   */
  map: string;
  /** The code of that map as the owner's device made it. Empty until it is ready. */
  code: string;
  /** Seconds on the clock of the city when the round began. */
  start: number;
  /** The first tick of the round in this city. What comes in from before it is about another one. */
  since: number;
  /** Where everybody begins, also every new day. Null until the city is there. */
  home: { x: number; y: number } | null;
  /** With Random: which of its cities this is (row 300). Null: this world has only one. */
  dice: Dice | null;
}
