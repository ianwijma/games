/**
 * Harbours that are built out into the sea (row 468): one with every kind of boat, a corner for boats that race, and a big yacht
 * marina. The map maker knows nothing of them. They are added to a finished city, always the same ones to the same city, and
 * everything comes at the end of its list. So the code of a city stays the same, every number in a save still means the same
 * thing, and a city that somebody has already gets them too. The plans to scale: research/54-harbours-with-many-boats.md.
 */
import type { Piece } from "./coastpiece";
import { Extras, type Point } from "./extras";
import { finderOf } from "./finder";
import { hash, Rng } from "./num";
import { holds, type PolySet } from "./poly";
import { Builder } from "./quays/builder";
import {
  Coastline,
  frameAt,
  GOOD,
  gapSquared,
  HIGH,
  lengthOf,
  type Room,
  STRIP,
} from "./quays/coastline";
import { ferriesFor } from "./quays/ferries";
import { PLANS, type Plan, smallPier } from "./quays/harbours";
import type { Ferry, Landing, Pier, Quay } from "./quays/kinds";
import { pieceOf } from "./shore";
import { type City, type Island, SPOT, SPOT_STRIDE } from "./types";

/** Metres between two of them, and at which distance from a safehouse a spot is hardly worth more than one far away. */
const [APART, FAR] = [330, 1500] as const;

/** Where the safehouses on the water are. */
const doorsOf = (city: City): Point[] =>
  city.islands.flatMap(({ spots, spotKind }) => {
    const out: Point[] = [];
    for (let n = spotKind.indexOf(SPOT.waterdoor); n >= 0; ) {
      out.push([spots[n * SPOT_STRIDE] as number, spots[n * SPOT_STRIDE + 1] as number]);
      n = spotKind.indexOf(SPOT.waterdoor, n + 1);
    }
    return out;
  });
/** Every second piece of a shore that somebody could build on. */
function shoresOf(city: City): { island: number; i: number; p: Piece }[] {
  return city.islands.flatMap((island, n) => {
    const out: { island: number; i: number; p: Piece }[] = [];
    // An island without a bridge has jetties of its own.
    if (island.far) return out;
    for (let i = 0; i < island.shoreKind.length; i += 2) {
      if (!GOOD.includes(island.shoreKind[i] as number)) continue;
      const p = pieceOf(island, i);
      if (p.deep <= STRIP && p.drop <= HIGH && p.sand <= 3) out.push({ island: n, i, p });
    }
    return out;
  });
}

/** The best places first. Only a guess from the shore: `frameAt` says whether it really fits. */
function placesFor(city: City, plan: Plan): { island: number; i: number; score: number }[] {
  const finder = finderOf(city);
  const doors = doorsOf(city);
  const all = shoresOf(city).map(({ island, i, p }) => {
    const zone = finder.zoneAt(...p.at(p.deep + 34));
    const near = Math.min(FAR, ...doors.map((at) => lengthOf(...p.at(0), ...at)));
    const off = Math.abs(near - plan.from) / FAR;
    return { island, i, score: ((zone && plan.fits[zone]) ?? 0.2) * 0.8 - off };
  });
  return all.sort((a, b) => b.score - a.score || a.island - b.island || a.i - b.i);
}
/** The room a small pier takes. */
const SMALL: Room = { left: 15, right: 15, deep: 38 };
/** Metres between two of them, from the middle of a harbour, and how far one may be from a safehouse to belong to it. */
const [SPREAD, BESIDE_QUAY, HOME] = [420, 230, 280] as const;
/** At least one close to every safehouse on the water, and then all along the coast (feedback 309). */
function piersFor(
  city: City,
  quays: readonly Quay[],
  coastOf: (island: number) => Coastline,
  extrasOf: (island: number) => Extras,
): Pier[] {
  const doors = doorsOf(city);
  const all = shoresOf(city).map(({ island, i, p }) => {
    const [x, y] = p.at(0);
    return { island, i, x, y, near: Math.min(FAR, ...doors.map((at) => lengthOf(x, y, ...at))) };
  });
  const homes = all.filter((a) => a.near < HOME).sort((a, b) => a.near - b.near || a.i - b.i);
  const piers: Pier[] = [];
  for (const { island, i, x, y } of [...homes, ...all]) {
    const isClose = (o: { x: number; y: number }, far: number) =>
      gapSquared(o.x, o.y, x, y) < far * far;
    if (piers.some((o) => isClose(o, SPREAD))) continue;
    if (quays.some((q) => isClose(q, BESIDE_QUAY))) continue;
    const own = coastOf(island);
    const f = frameAt(own, i, SMALL);
    if (!f) continue;
    const rng = new Rng(hash(city.thingSeed, island, i, 309), 0);
    const h = new Builder(extrasOf(island), f, own, rng);
    smallPier(h);
    const { berths, covers } = h;
    piers.push({ key: `${island}:${i}`, island, x: f.x, y: f.y, berths, covers });
  }
  return piers;
}

/**
 * All that is added to one city. Only plain data, so it can go to another thread: a city that goes there itself is a copy, and of a copy
 * nobody knows what was worked out for it. See `harboursOf`.
 */
export interface Harbours {
  /** The map code of that city. They fit no other one. */
  code: string;
  quays: readonly Quay[];
  piers: readonly Pier[];
  ferries: readonly Ferry[];
  /** Per island what is built there. */
  added: ReadonlyMap<number, Pick<Island, "paths" | "spots" | "spotKind">>;
}
function madeFor(city: City): Harbours {
  const coasts = new Map<number, Coastline>();
  const extras = new Map<number, Extras>();
  const coastOf = (island: number): Coastline => {
    const own = coasts.get(island) ?? new Coastline(city, island);
    coasts.set(island, own);
    return own;
  };
  const extrasOf = (island: number): Extras => {
    const own = extras.get(island) ?? new Extras();
    extras.set(island, own);
    return own;
  };
  const quays: Quay[] = [];
  PLANS.forEach((plan, k) => {
    for (const { island, i } of placesFor(city, plan)) {
      const [x, y] = pieceOf(city.islands[island] as Island, i).at(0);
      if (quays.some((q) => gapSquared(q.x, q.y, x, y) < APART * APART)) continue;
      const own = coastOf(island);
      const f = frameAt(own, i, plan);
      if (!f) continue;
      const rng = new Rng(hash(city.thingSeed, island, i, 468), k, 0);
      const h = new Builder(extrasOf(island), f, own, rng);
      plan.draw(h);
      const [mx, my] = h.at(0, 60);
      const { gate, berths, covers, lap } = h;
      const where = { x: mx, y: my, gate, dx: f.ox, dy: f.oy };
      quays.push({ kind: plan.kind, island, ...where, berths, covers, lap });
      break;
    }
  });
  const piers = piersFor(city, quays, coastOf, extrasOf);
  const ferries = ferriesFor(city, quays, piers, coastOf, extrasOf);
  const added = new Map(
    Array.from(extras, ([n, { paths, spots, spotKind }]) => [
      n,
      { paths: paths.pack(), spots: spots.take(), spotKind: spotKind.take() },
    ]),
  );
  return { code: city.code, quays, piers, ferries, added };
}

const joined = <T extends Float32Array | Uint8Array | Uint32Array>(a: T, b: T): T => {
  const all = new (a.constructor as new (size: number) => T)(a.length + b.length);
  all.set(a);
  all.set(b, a.length);
  return all;
};
function joinedPaths(a: PolySet, b: PolySet): PolySet {
  const from = a.start[a.start.length - 1] as number;
  return {
    start: joined(a.start, b.start.slice(1).map((v) => v + from) as Uint32Array),
    xy: joined(a.xy, b.xy),
    tag: joined(a.tag, b.tag),
    kind: joined(a.kind, b.kind),
  };
}

/** Which one came of which, and back. */
const [grown, bare] = [new WeakMap<City, City>(), new WeakMap<City, City>()];
const builtIn = new WeakMap<City, Harbours>();
/**
 * The same city with its harbours. Give it a city as the map maker or a file made it. `made`: what `harboursOf` gave for the same city in
 * another thread. Working that out takes half a second and more, and putting it in hardly anything. Those of another city are not used.
 */
export function withQuays(city: City, made?: Harbours): City {
  if (builtIn.has(city)) return city;
  const old = grown.get(city);
  if (old) return old;
  const harbours = made?.code === city.code ? made : madeFor(city);
  const islands = city.islands.map((island, n): Island => {
    const own = harbours.added.get(n);
    if (!own) return island;
    const later = { paths: island.paths.kind.length, spots: island.spotKind.length };
    return {
      ...island,
      later,
      paths: joinedPaths(island.paths, own.paths),
      spots: joined(island.spots, own.spots),
      spotKind: joined(island.spotKind, own.spotKind),
    };
  });
  const whole: City = { ...city, islands };
  builtIn.set(whole, harbours);
  grown.set(city, whole);
  bare.set(whole, city);
  return whole;
}
/** What was added to a city that `withQuays` gave. To send along with the city that it was given: see `withoutQuays`. Null for any other. */
export const harboursOf = (city: City): Harbours | null => builtIn.get(city) ?? null;
/** The city that `withQuays` was given. That is what a level file holds: its code is about this one. Of any other city it is that city. */
export const withoutQuays = (city: City): City => bare.get(city) ?? city;
/** The harbours of a city that `withQuays` gave, and its small piers. Of any other one there are none. */
export const quaysOf = (city: City): readonly Quay[] => builtIn.get(city)?.quays ?? [];
export const piersOf = (city: City): readonly Pier[] => builtIn.get(city)?.piers ?? [];
/**
 * The ferry lines of a city that `withQuays` gave: first the one between two islands with bridges, when a route is any good, and then one
 * to every island without a bridge where it goes.
 */
export const ferriesOf = (city: City): readonly Ferry[] => builtIn.get(city)?.ferries ?? [];
/** The line between two islands that you can drive to as well. Null: there is none, because no route is any good. */
export const ferryOf = (city: City): Ferry | null =>
  ferriesOf(city).find((f) => f.landings.every((l) => !city.islands[l.island]?.far)) ?? null;

/** Whether something of the old map stood where a harbour is now. `n`: which spot of that island. */
export function isBuiltOver(city: City, island: number, n: number): boolean {
  const own = city.islands[island];
  if (!own?.later || n >= own.later.spots) return false;
  const [x, y] = [own.spots[n * SPOT_STRIDE] as number, own.spots[n * SPOT_STRIDE + 1] as number];
  const covered = (q: Quay | Pier | Landing, far: number) =>
    q.island === island &&
    gapSquared(q.x, q.y, x, y) < far * far &&
    q.covers.some((shape) => holds(shape, x, y));
  if (ferriesOf(city).some((f) => f.landings.some((q) => covered(q, 280)))) return true;
  return quaysOf(city).some((q) => covered(q, 200)) || piersOf(city).some((q) => covered(q, 90));
}
