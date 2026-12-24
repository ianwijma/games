/**
 * What a save keeps of the city, and the check of one that comes in: a save can come from a file. Whatever
 * has the wrong shape is refused as a whole. A car this version does not have any more is only left out
 * (`LiveCity.load`), because that is no reason to lose a city.
 */
import type { Rgb } from "../drive/vehicles";

/** Something small that is gone: its name, and where it stood. */
export type Took = readonly [name: string, x: number, y: number];
/** What is kept of a player who left, or for a save. */
export interface Kept {
  x: number;
  y: number;
  money: number;
  /** The number of the car they sat in, or 0. */
  car: number;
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
  kept: Record<string, Kept>;
  cars: SavedCar[];
  trailers: SavedTrailer[];
}

/** The most small things and loose cars that are believed. A town never has that many. */
const [MOST_THINGS, MOST_CARS] = [60_000, 1000];

export const isBag = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const num = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error("not a number");
  return v;
};
export const text = (v: unknown, most: number): string => {
  if (typeof v !== "string" || v.length > most) throw new Error("not a text");
  return v;
};
export const paint = (v: unknown): Rgb => {
  if (!Array.isArray(v) || v.length !== 3) throw new Error("not a colour");
  return [num(v[0]), num(v[1]), num(v[2])];
};
const flag = (v: unknown): boolean => {
  if (typeof v !== "boolean") throw new Error("not a yes or no");
  return v;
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
function list<T>(v: unknown, most: number, read: (one: unknown) => T): T[] {
  if (!Array.isArray(v) || v.length > most) throw new Error("bad list");
  return v.map(read);
}

const readTook = (t: unknown): Took => {
  if (!Array.isArray(t)) throw new Error("bad thing");
  return [text(t[0], 80), num(t[1]), num(t[2])];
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
    dice: num(c.dice),
    from: text(c.from, 80),
    x: num(c.x),
    y: num(c.y),
    dir: num(c.dir),
    h: num(c.h),
    damage,
    mends: num(c.mends),
    fuse: c.fuse === null ? null : num(c.fuse),
    doused: flag(c.doused),
    trailer: trailer && { kind: text(trailer.kind, 40), dir: num(trailer.dir) },
  };
}
function readTrailer(raw: unknown): SavedTrailer {
  const t = bag(raw);
  const at = { x: num(t.x), y: num(t.y), dir: num(t.dir) };
  return { id: handle(t.id), kind: text(t.kind, 40), dice: num(t.dice), ...at };
}

export function readWorld(raw: unknown): SavedWorld {
  if (!isBag(raw) || !isBag(raw.kept)) throw new Error("no world");
  const kept: Record<string, Kept> = {};
  for (const [id, one] of Object.entries(raw.kept)) {
    const k = bag(one);
    // The first saves of the previews know nothing about cars.
    const car = handle(k.car ?? 0, 0);
    kept[text(id, 80)] = { x: num(k.x), y: num(k.y), money: num(k.money), car };
  }
  return {
    time: num(raw.time),
    log: list(raw.log, MOST_THINGS, readTook),
    kept,
    cars: list(raw.cars ?? [], MOST_CARS, readCar),
    trailers: list(raw.trailers ?? [], MOST_CARS, readTrailer),
  };
}
