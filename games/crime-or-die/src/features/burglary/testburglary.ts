/**
 * A hotel of paper, for the tests of who breaks into its rooms: one floor with a few locked doors at a slant on the map, a town that only
 * writes down what it was told, and somebody who stands exactly where a test wants. There is no city and nobody moves.
 *
 * What is in a room, and whether somebody hears it, is what the game says.
 */
import type { Guest } from "../../play/guest";
import type { Town } from "../../play/town";
import type { HotelStyle } from "../../shops/hotelsite";
import type { Room } from "../../shops/room";
import type { Lock } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { Burglaries } from "./rules";
import type { Haul } from "./types";

/** A spot on the floor, in metres from the left end of its front. */
export interface Spot {
  a: number;
  b: number;
}

/** A floor of a hotel. `house`: which building of its island that is, so there is one with the same number on every other island. */
export function floorOf({
  island = 0,
  house = 12,
  level = 1,
  style = "motel" as HotelStyle | null,
} = {}) {
  const kind = { id: "paper", goods: [], guests: [0, 0], staff: [0, 0] };
  const at = { x: 100, y: 200, ux: 0.6, uy: -0.8, wide: 24, deep: 20, seed: 4200 + level };
  const mall = { level, ...(style && { hotel: { site: { style } } }) };
  const own = { key: `${island}:${house}:${level}`, house: { island, index: house } };
  return { ...own, kind, mall, ...at } as unknown as Unit;
}
export const FLOOR = floorOf();

/** The door of a room, with the spot before it. In the game `da` is always 0, and `db` is 1 or -1: the rooms lie along a corridor. */
export const lockAt = (
  number: number,
  a: number,
  b: number,
  da = 0,
  db = 1,
  open = false,
): Lock => {
  const [near, far] = [b + db * 0.7, b + db * 0.9];
  const rect = { a0: a - 0.5, a1: a + 0.5, b0: Math.min(near, far), b1: Math.max(near, far) };
  return { ...rect, number, open, before: { a, b, da, db } };
};
/** On both sides of the corridor, one that looks along both ways of the floor at once, and one that the cleaner left open. */
export const [LEFT, RIGHT, SLANT, OPEN] = [
  lockAt(101, 4, 9),
  lockAt(102, 12, 7, 0, -1),
  lockAt(103, 19, 9, 0.6, 0.8),
  lockAt(104, 8, 9, 0, 1, true),
] as const;
export const LOCKS: readonly Lock[] = [LEFT, RIGHT, SLANT, OPEN];

/** Nothing stands on that floor, and nobody works there. */
export function roomWith(locks: readonly Lock[], { kind, wide, deep }: Unit = FLOOR): Room {
  const halls = { stalls: [], exits: [], lifts: [], posts: [], locks };
  const empty = { walls: [], counters: [], tills: [], things: [], spots: [{ a: 1, b: 1 }] };
  const size = { wide, deep, door: 5, half: 1, split: deep, inner: 5 };
  return { kind, ...size, ...empty, halls } as unknown as Room;
}

/** To the millimetre: what is behind that is another number on another machine. */
export const mm = (n: number): number => Math.round(n * 1000) / 1000 || 0;
const on = (floor: Unit, { a, b }: Spot) => onMapOf(floor, a, b).map(mm);

/** The side of the town. `said`: what it was told, in that order. */
export function paperHotel(locks: readonly Lock[] = LOCKS) {
  const said: unknown[][] = [];
  const taken = new Set<string>();
  const town = {
    now: 1000,
    systems: { jobs: { day: 0 as number | null, quota: null as number | null } },
    stands: {
      taken,
      roomIn: (floor: Unit) => ({ room: roomWith(locks, floor) }),
      take(key: string, x: number, y: number) {
        taken.add(key);
        said.push(["take", key, x, y]);
      },
      /** Only what comes back: nothing else is asked here. */
      gone(name: string, x: number, y: number) {
        taken.delete(name.replace(/^back:/, ""));
        said.push(["gone", name, x, y]);
      },
    },
    police: {
      heldUp: (by: Guest, x: number, y: number) =>
        void said.push(["police", nameOf(by), mm(x), mm(y)]),
    },
    earn: (by: Guest, much: number, x: number, y: number) =>
      void said.push(["earns", nameOf(by), much, mm(x), mm(y)]),
  };
  const rules = new Burglaries(town as unknown as Town);
  /** Somebody who plays, and whether they can use what they find. */
  const guest = (name: string, { can = true, ...more }: { can?: boolean } & object = {}) =>
    ({
      ...{ name, hero: { x: 0, y: 0, h: 3 }, shop: 77, helpless: false, gone: false },
      takes(drop: { what: string; x: number; y: number }) {
        said.push(["finds", name, { ...drop, x: mm(drop.x), y: mm(drop.y) }]);
        return can;
      },
      hauled: (haul: Haul) => void said.push(["haul", name, haul]),
      ...more,
    }) as unknown as Guest;
  const ann = guest("ann");
  /** What the town was told while this happened. */
  const tells = (act: () => void) => {
    said.length = 0;
    act();
    return said.map((line) => [...line]);
  };
  const stands = (by: Guest, { a, b }: Spot, floor = FLOOR) => {
    [by.hero.x, by.hero.y] = onMapOf(floor, a, b);
  };
  /** They go through that room, past a door that is open by then. */
  const searches = (number: number, by = ann, floor = FLOOR) =>
    tells(() => rules.searches(by, floor, number));
  return {
    ...{ rules, town, taken, ann, guest, stands, searches, tells },
    opens: (number: number, kicked = false, by = ann, floor = FLOOR) =>
      tells(() => rules.opens(by, floor, number, kicked)),
    /** All at once: they stand in the middle of that room, its door is open, and they go through it. */
    robs(number: number, by = ann, floor = FLOOR) {
      const lock = locks.find((l) => l.number === number) as Lock;
      stands(by, { a: lock.before.a + lock.before.da, b: lock.before.b + lock.before.db }, floor);
      taken.add(`lock:${floor.key}#${number}`);
      return searches(number, by, floor);
    },
  };
}
const nameOf = (by: Guest) => (by as unknown as { name: string }).name;
/** Where that spot of the floor is on the map. */
export const mapOf = (spot: Spot, floor = FLOOR) => on(floor, spot);
