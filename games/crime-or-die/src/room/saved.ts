/**
 * What a save keeps of the city, and the check of one that comes in: a save can come from a file. Whatever
 * has the wrong shape is refused as a whole. A car this version does not have any more is only left out
 * (`LiveCity.load`), because that is no reason to lose a city.
 */
import type { Rgb } from "../drive/vehicles";
import { type Gear, START } from "../people/arms";
import {
  COUNTS,
  type Counts,
  ENDS,
  KEPT,
  type Life,
  noStats,
  type Past,
  type Stats,
} from "../play/lives";
import type { Tally } from "../play/run";
import { noOwn, type OwnSteps, readSteps } from "../play/upgrades";
import { count, isBag, list, num, oneOf, text } from "./checks";
import { readPaths, type SavedPath } from "./pathsave";
import { noTally, readTally } from "./run";
import { FAR, isGear } from "./wire/checks";

/** Something small that is gone: its name, and where it stood. */
export type Took = readonly [name: string, x: number, y: number];
/** What is kept of a player who left, or for a save. */
export interface Kept {
  x: number;
  y: number;
  money: number;
  /** The number of the car they drove, or 0. And of the one they sat in while somebody else drove. */
  car: number;
  along: number;
  /** From 0 to 100. Without health they were down. */
  health: number;
  armour: number;
  /** What they have to hit and shoot with, and how many bullets. */
  gear: Gear;
  /** What they did today, for the report at the end of the day. */
  tally: Tally;
  /** What they had made better about themselves in a safehouse (row 401). */
  ups: OwnSteps;
  /** What they did in all their lives (row 414). */
  stats: Stats;
}
/** A bag with the money of somebody. All the rest that lies on the street is there again by itself. */
export interface SavedCash {
  x: number;
  y: number;
  h: number;
  much: number;
  /** The shop it lies in, or 0. */
  shop: number;
  /** The player who dropped it. A save from before 29 December 2026 does not say. */
  whose?: string;
}
/** A loose car. It stands still: whoever drove it says where it is as soon as they are back. */
export interface SavedCar {
  /** The number it keeps, so a page that lived on still knows it. */
  id: number;
  name: string;
  colour: Rgb;
  dice: number;
  /** The parking place it came from, or empty. */
  from: string;
  x: number;
  y: number;
  dir: number;
  h: number;
  damage: number;
  mends: number;
  /** Seconds until it explodes, below zero when it did. Null: it does not burn. */
  fuse: number | null;
  doused: boolean;
  trailer: { kind: string; dir: number } | null;
}
/** A trailer that nobody pulls. */
export interface SavedTrailer {
  id: number;
  kind: string;
  dice: number;
  x: number;
  y: number;
  dir: number;
}
export interface SavedWorld {
  time: number;
  log: Took[];
  /** Where somebody cut their way through a land. Not given: nowhere. */
  paths?: SavedPath[];
  kept: Record<string, Kept>;
  cars: SavedCar[];
  trailers: SavedTrailer[];
  /** What was taken out of the traffic, and until when nothing drives in its place. */
  traffic: [id: number, until: number][];
  /** Vehicles taken from a yard, and when. */
  yards: [name: string, when: number][];
  cash: SavedCash[];
  /** Where somebody picked something up, and in how many seconds there is something new. */
  found: [part: string, seconds: number][];
  /** Parts of piers that float: the names of their pieces, where their middle is, and how far they turned. */
  rafts: { keys: string[]; x: number; y: number; dir: number }[];
}

/** The most small things, loose cars and taken vehicles that are believed. A town never has that many. */
const [MOST_THINGS, MOST_CARS, MOST_TAKEN] = [60_000, 1000, 20_000];
/** Metres up or down, and how far something is turned. */
const [HIGH, TURN] = [200, 1000];

const spot = (o: Record<string, unknown>) => ({ x: num(o.x, FAR), y: num(o.y, FAR) });
export const paint = (v: unknown): Rgb => {
  if (!Array.isArray(v) || v.length !== 3) throw new Error("not a colour");
  return [num(v[0]), num(v[1]), num(v[2])];
};
const flag = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw new Error("not a yes or no");
  return v;
};
/** Of a hundred. */
const part = (v: unknown): number => {
  const n = num(v, 100);
  if (n < 0) throw new Error("less than nothing");
  return n;
};
/** Two bytes on the wire. `least`: 0 when there can be none. */
const handle = (v: unknown, least = 1): number => {
  const n = num(v);
  if (!Number.isInteger(n) || n < least || n > 65535) throw new Error("not a handle");
  return n;
};
const bag = (v: unknown): Record<string, unknown> => {
  if (!isBag(v)) throw new Error("not a thing");
  return v;
};
const readTook = (t: unknown): Took => {
  if (!Array.isArray(t)) throw new Error("bad thing");
  return [text(t[0], 80), num(t[1], FAR), num(t[2], FAR)];
};
const pair = (raw: unknown): [unknown, unknown] => {
  if (!Array.isArray(raw) || raw.length !== 2) throw new Error("not a pair");
  return [raw[0], raw[1]];
};
function readCar(raw: unknown): SavedCar {
  const c = bag(raw);
  const damage = num(c.damage);
  if (damage < 0 || damage > 100) throw new Error("bad damage");
  const trailer = c.trailer === null ? null : bag(c.trailer);
  return {
    id: handle(c.id),
    name: text(c.name, 40),
    colour: paint(c.colour),
    dice: num(c.dice, 1),
    from: text(c.from, 80),
    ...spot(c),
    dir: num(c.dir, TURN),
    h: num(c.h, HIGH),
    damage,
    mends: handle(c.mends, 0),
    fuse: c.fuse === null ? null : num(c.fuse, 100),
    doused: flag(c.doused),
    trailer: trailer && { kind: text(trailer.kind, 40), dir: num(trailer.dir, TURN) },
  };
}
function readTrailer(raw: unknown): SavedTrailer {
  const t = bag(raw);
  const own = { id: handle(t.id), kind: text(t.kind, 40), dice: num(t.dice, 1) };
  return { ...own, ...spot(t), dir: num(t.dir, TURN) };
}

const counts = (v: Record<string, unknown>): Counts => {
  const { all } = noStats();
  // The first ones know nothing about the army.
  for (const c of COUNTS) all[c] = count(v[c] ?? 0);
  return all;
};
const life = (raw: unknown): Life => {
  const v = bag(raw);
  const seconds = num(v.seconds);
  if (seconds < 0) throw new Error("a life before it began");
  return { ...counts(v), seconds, heat: count(v.heat, 9) };
};
function readStats(raw: unknown): Stats {
  const s = bag(raw);
  const past = list(s.past, KEPT, (v): Past => ({ ...life(v), how: oneOf(ENDS, bag(v).how) }));
  return { lives: count(s.lives), all: counts(bag(s.all)), now: life(s.now), past };
}

export function readWorld(raw: unknown): SavedWorld {
  if (!isBag(raw) || !isBag(raw.kept)) throw new Error("no world");
  const kept: Record<string, Kept> = {};
  for (const [id, one] of Object.entries(raw.kept)) {
    const k = bag(one);
    // The first saves of the previews know nothing about cars, or only about who drove them.
    const [car, along] = [handle(k.car ?? 0, 0), handle(k.along ?? 0, 0)];
    // Nor about health.
    const [health, armour] = [part(k.health ?? 100), part(k.armour ?? 0)];
    // Nor about weapons.
    const gear = k.gear ?? START;
    if (!isGear(gear)) throw new Error("bad gear");
    // Nor about days.
    const tally = k.tally === undefined ? noTally() : readTally(k.tally);
    // Nor about upgrades: then nothing was bought.
    const ups = readSteps(k.ups, noOwn());
    // Nor about lives: then this is their first one.
    const stats = k.stats === undefined ? noStats() : readStats(k.stats);
    const own = { car, along, health, armour, gear, tally, ups, stats };
    kept[text(id, 80)] = { ...spot(k), money: num(k.money), ...own };
  }
  const cash = (v: unknown): SavedCash => {
    const c = bag(v);
    const much = num(c.much);
    if (much < 0) throw new Error("less than nothing");
    // Some saves say whether it was hot. After a load the police are after nobody, so that means nothing any more.
    const own = c.whose === undefined ? {} : { whose: text(c.whose, 80) };
    return { ...spot(c), h: num(c.h, HIGH), much, shop: num(c.shop ?? 0, 0xffffffff), ...own };
  };
  const taken = (v: unknown): [number, number] => {
    const [id, until] = pair(v);
    return [num(id, Number.MAX_SAFE_INTEGER), num(until)];
  };
  const yard = (v: unknown): [string, number] => {
    const [name, when] = pair(v);
    return [text(name, 80), num(when)];
  };
  return {
    time: num(raw.time),
    log: list(raw.log, MOST_THINGS, readTook),
    ...(raw.paths !== undefined && { paths: readPaths(raw.paths) }),
    kept,
    cars: list(raw.cars ?? [], MOST_CARS, readCar),
    trailers: list(raw.trailers ?? [], MOST_CARS, readTrailer),
    traffic: list(raw.traffic ?? [], MOST_TAKEN, taken),
    yards: list(raw.yards ?? [], MOST_TAKEN, yard),
    cash: list(raw.cash ?? [], MOST_CARS, cash),
    found: list(raw.found ?? [], MOST_TAKEN, yard),
    rafts: list(raw.rafts ?? [], MOST_CARS, (v) => {
      const raft = bag(v);
      const keys = list(raft.keys, MOST_TAKEN, (key) => text(key, 80));
      return { ...spot(raft), dir: num(raft.dir, TURN), keys };
    }),
  };
}
