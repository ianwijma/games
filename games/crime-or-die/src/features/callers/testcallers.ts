/**
 * A street of paper, for the tests of who walks between the street and the shops: shops with two doors and as many places for customers as
 * a test wants, and people who only write down where they were sent. There is no city and nobody moves, so somebody can be due in exactly
 * so many seconds.
 *
 * The shops themselves are real, so who is in there by the clock is what the game says.
 */
import { hashText } from "../../map/num";
import type { Look } from "../../people/look";
import type { Guest } from "../../play/guest";
import type { Town } from "../../play/town";
import type { Caller, Leaver } from "../../shops/comings";
import { shopId } from "../../shops/company";
import type { ShopKind } from "../../shops/kind";
import type { Room } from "../../shops/room";
import type { Stand } from "../../shops/spots";
import type { Unit } from "../../shops/unit";
import { busyAt, lookAt, nextAt, PLACES, type Visit, visitAt } from "../../shops/visits";
import type { Walker } from "../../traffic/walker";
import { Callers } from "./rules";

type Spot = { x: number; y: number };

/** In the evening it gets quiet, so not every visit is one: see `comes` of a visit. */
export const HOUR = 21;
/** The clock of the town. That of the street, which the visits go by, is another one. */
export const NOW = 1000;
/** Where somebody stands before the first and before the second door of every shop here, 1.6 metres out of it. */
export const OUT = [
  [100.52, 196.64],
  [105.952, 193.264],
] as const;
const DOORS = [
  { a: 3, b: 0, da: 0, db: -1, half: 1 },
  { a: 8, b: 2, da: 0.6, db: -0.8, half: 1 },
];

/** Shop number so much, at a slant. So many customers fit in there: see `PLACES`. */
export function shop(n: number, places = 1): Unit {
  const guests = Math.max(0, (places - 0.5) / PLACES);
  const kind = {
    ...{ id: "paper", goods: [], guests: [guests, guests], staff: [0, 0] },
    colours: [
      [200, 60, 50],
      [250, 250, 250],
    ],
  } as unknown as ShopKind;
  const at = { x: 100, y: 200, ux: 0.6, uy: -0.8, wide: 12, deep: 12, seed: 70 + n };
  return { key: `0:${n}`, kind, ...at } as unknown as Unit;
}
export const idOf = (u: Unit) => shopId(hashText(u.key));

/** What is in there besides the customers who walk round. */
export interface Inner {
  /** Who works there, and who goes round in there: what they look like each time. */
  posts?: number;
  crew?: (turn: number) => Look;
  /** Customers who sit at a table. Theirs are the first places. */
  seats?: number;
  /** It is a floor somewhere up in a building, without a door on the street. */
  isUp?: boolean;
}
const SPOT: Stand = { a: 5, b: 5, da: 0, db: 1 };
function roomOf({ kind, wide, deep }: Unit, { posts = 0, crew, seats = 0, isUp }: Inner): Room {
  const spots = (many: number) => Array.from({ length: many }, () => ({ ...SPOT }));
  const halls = {
    ...{ stalls: [], exits: isUp ? [] : DOORS, lifts: isUp ? DOORS : [], posts: spots(posts) },
    crew: crew ? [{ round: { at: () => SPOT }, look: crew }] : [],
  };
  const empty = { walls: [], counters: [], tills: [], things: [], spots: [SPOT] };
  return {
    ...{ kind, wide, deep, door: 5, half: 1, split: deep, inner: 5, ...empty, halls },
    tables: { rugs: [], dealers: [], players: spots(seats) },
  } as unknown as Room;
}

// --- By the clock ---

const busy = (u: Unit) => busyAt(u.kind, HOUR);
export const visitOf = (u: Unit, slot: number, time: number, sits = false): Visit =>
  visitAt(u.seed, slot, time, busy(u), sits);
/** Seconds until somebody comes for the next visit to that place, or null when nobody does. */
export function dueIn(u: Unit, slot: number, time: number, sits = false): number | null {
  const v = nextAt(u.seed, slot, time, busy(u), sits);
  return v.comes ? v.since - time : null;
}
/** The first so many visits to that place that are like this. */
export function visits(
  u: Unit,
  many: number,
  isFine: (v: Visit) => boolean = (v) => v.comes,
  { slot = 0, sits = false } = {},
): Visit[] {
  const out: Visit[] = [];
  for (let time = 5000; out.length < many && time < 1e6; time += 50) {
    const v = visitOf(u, slot, time, sits);
    if (isFine(v) && out.at(-1)?.trip !== v.trip) out.push(v);
  }
  if (out.length < many) throw new Error("There are no such visits");
  return out;
}
export const visit = (u: Unit, isFine?: (v: Visit) => boolean, where = {}): Visit =>
  visits(u, 1, isFine, where)[0] as Visit;
/** The first moment at which this is so. */
export function when(isSo: (time: number) => boolean): number {
  for (let time = 5000; time < 2e5; time += 0.25) if (isSo(time)) return time;
  throw new Error("It is never so");
}

// --- Who is there ---

/** Somebody who plays. */
export const player = (x: number, y: number, more: { shop?: number; h?: number } = {}): Guest =>
  ({ hero: { x, y, h: more.h ?? 0 }, shop: more.shop ?? 0 }) as unknown as Guest;
/** Clothes that nobody here has by the clock. */
export const OTHER: Look = lookAt(9, 9, 9);
/** Somebody on the pavement before the first door, who can be in any door in so many seconds. */
export const passer = (takes: number | null, more: object = {}): Walker => {
  const look = { ...OTHER };
  const well = { hurt: false, duty: false, hangs: false, phoning: false };
  const free = { state: "walk", leader: null, errand: null, home: null, foe: null };
  const [x, y] = OUT[0];
  return { x, y, look, kind: look.kind, ...well, ...free, takes, ...more } as unknown as Walker;
};

/** The street before these shops. `said`: what it was asked. `says`: what it answers, for a test to change. */
export function paperStreet(near: Unit[] = [shop(1)], inner: Inner = {}) {
  const said = {
    /** Came out of a door and walks on. */
    joined: [] as unknown[][],
    /** Came out of a door and runs. */
    burst: [] as [x: number, y: number, look: Look, dx: number, dy: number, long: number][],
    /** Comes from where nobody sees them, for a door. */
    came: [] as [x: number, y: number, look: Look, wait: number][],
    /** Is on their way in. */
    sent: [] as { w: Walker; at: number[]; arrives: () => void }[],
    welcomed: [] as [shop: number, caller: Caller, door: number][],
    dry: [] as number[][],
    /** Somebody tells the police: about whom, who tells it, and where. */
    told: [] as [who: Guest, w: unknown, x: number, y: number][],
    asked: [] as number[][],
    clear: [] as [from: Spot, to: Spot][],
    /** Round whom it looked for shops, and which of those it furnished. */
    looked: [] as number[][],
    furnished: [] as string[],
  };
  const says = {
    ...{ near, comes: null as Walker | null, bursts: true, told: true },
    ...{ pavement: { x: 1, y: 2 } as Spot | null, isClear: (_to: Spot) => true },
  };
  const walkers: Walker[] = [];
  const people = {
    walkers,
    join: (...all: unknown[]) => void said.joined.push(all),
    bursts(...all: (typeof said.burst)[number]) {
      said.burst.push(all);
      return says.bursts ? { number: said.burst.length } : null;
    },
    comes(...all: (typeof said.came)[number]) {
      said.came.push(all);
      return says.comes;
    },
    turnOff(x: number, y: number) {
      said.asked.push([x, y]);
      return says.pavement;
    },
    reaches: (w: Walker & { takes?: number | null }) => w.takes ?? null,
    sends(w: Walker, x: number, y: number, arrives: () => void) {
      // From here on they have something to do, so nobody sends them once more.
      w.errand = { x, y, s: 0, arrives };
      said.sent.push({ w, at: [x, y], arrives });
    },
  };
  const guests = [player(...OUT[0])];
  const town = {
    ...{ now: NOW, guests },
    flow: { time: 5000, hour: HOUR, walkers: 100, people },
    police: {
      ranOut(...all: (typeof said.told)[number]) {
        said.told.push(all);
        return says.told;
      },
      clear(from: Spot, to: Spot) {
        said.clear.push([from, to]);
        return says.isClear(to);
      },
    },
    stands: {
      taken: new Set<string>(),
      unitsNear(x: number, y: number, reach: number) {
        said.looked.push([x, y, reach]);
        return says.near;
      },
      roomIn(u: Unit) {
        said.furnished.push(u.key);
        return { room: roomOf(u, inner) };
      },
    },
    welcomes: (...all: (typeof said.welcomed)[number]) => void said.welcomed.push(all),
    runsDry: (...all: number[]) => void said.dry.push(all),
  };
  const callers = new Callers(town as unknown as Town);
  /** It looks round so many times more. */
  const looks = (many = 1) => {
    for (let k = 0; k < many; k++) {
      town.now += 0.7;
      callers.step();
    }
  };
  return {
    ...{ callers, town, said, says, guests, walkers, looks },
    /** It is so late for the visits, and every shop is furnished: that takes a look, in which nobody goes in or out. */
    at(time: number) {
      town.flow.time = time;
      const { near } = says;
      for (const u of near) {
        says.near = [u];
        looks();
      }
      says.near = near;
      for (const list of Object.values(said)) list.length = 0;
    },
    /** On the page of `by` somebody goes out of a door of that shop. Who it is not about is the first customer. */
    leaves(u: Unit, more: Partial<Leaver>, by: Guest = guests[0] as Guest) {
      const { trip } = visitOf(u, 0, town.flow.time);
      callers.leaves(by, u, { who: 0, trip, door: 0, haste: "walks", ...more });
    },
  };
}
