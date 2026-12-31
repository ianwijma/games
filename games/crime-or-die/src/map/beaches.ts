/**
 * What kind of beach every bay is (L10 of the feedback): one with towels, one with dunes, a wild one, or one with fishing boats.
 * The map makes them all with towels. This looks at what lies behind them, so it follows from the finished map: nothing of it is
 * stored, and no old map changes. Everything that has to do with a beach asks here. What lies on them: see `flotsam.ts`.
 */
import type { Piece } from "./coastpiece";
import { finderOf } from "./finder";
import { hash, unit } from "./num";
import { holds, type Poly } from "./poly";
import type { ZoneName } from "./settings";
import { pieceOf } from "./shore";
import { type City, type Island, SHORE, SPORT, SPOT, SPOT_STRIDE } from "./types";

export type BeachKind = "towels" | "dunes" | "wild" | "boats";

/** Between two rocky points. */
export interface Bay {
  island: number;
  kind: BeachKind;
  /** Its points of the shore, in order. */
  points: number[];
  long: number;
  /** Metres of sand where it is widest. */
  wide: number;
  seed: number;
}

/** With less sand than this a bay ends, and shorter than this it is only a corner. In metres. */
const [LEAST, SHORT] = [4, 110];
/** With so many beaches a city has one of every kind. */
const ENOUGH = 5;
/** Metres from a big ride within which every beach has towels. */
const FAIR = 260;
type Weights = readonly [towels: number, dunes: number, wild: number, boats: number];
const KINDS: readonly BeachKind[] = ["towels", "dunes", "wild", "boats"];
/** How often each kind is there, by what lies behind the coast road. */
const FITS: Partial<Record<ZoneName, Weights>> = {
  countryside: [0.5, 5, 4, 1],
  parks: [2, 5, 2, 0.5],
  airport: [0, 3, 5, 0],
  suburbs: [4, 4, 1, 1.5],
  "rich-side": [5, 4.5, 0.5, 0],
  "ultra-rich": [7, 4, 0, 0],
  "poor-side": [3, 0.5, 2.5, 5],
  industry: [0.5, 0.5, 4, 5],
  waterfront: [4, 0, 0, 5],
  "leisure-coast": [7, 2.5, 0.3, 0.7],
};

/** The bays of one island, without their kind. */
function cut(island: Island, n: number): Omit<Bay, "kind" | "seed">[] {
  const count = island.shoreKind.length;
  const sandy = (i: number) =>
    island.shoreKind[(i + count) % count] === SHORE.sand &&
    (island.sand[(i + count) % count] as number) >= LEAST;
  const out: Omit<Bay, "kind" | "seed">[] = [];
  for (let i = 0; i < count; i++) {
    if (!sandy(i) || sandy(i - 1)) continue;
    const points: number[] = [];
    let [long, wide] = [0, 0];
    for (let k = i; sandy(k) && points.length < count; k++) {
      const p = pieceOf(island, k % count);
      points.push(k % count);
      long += p.long;
      wide = Math.max(wide, p.sand);
    }
    if (long >= SHORT) out.push({ island: n, points, long, wide });
  }
  return out;
}

/** Whether a big wheel or another ride stands close to it. */
function hasFair(island: Island, bay: Bay): boolean {
  const rides: readonly number[] = [SPOT.wheel, SPOT.coaster, SPOT.carousel, SPOT.droptower];
  const { spots, spotKind } = island;
  return spotKind.some((kind, s) => {
    if (!rides.includes(kind)) return false;
    const [x, y] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
    return bay.points.some((i) => {
      const [px, py] = pieceOf(island, i).at(0);
      return (px - x) * (px - x) + (py - y) * (py - y) < FAIR * FAIR;
    });
  });
}

const known = new WeakMap<City, Bay[]>();
/** Every beach of a city. */
export function baysOf(city: City): Bay[] {
  const old = known.get(city);
  if (old) return old;
  const finder = finderOf(city);
  /** How well every kind fits each of them. */
  const fits = new Map<Bay, readonly number[]>();
  const all = city.islands.flatMap((island, n) =>
    cut(island, n).map((bay): Bay => {
      const weights = [0.2, 0.2, 0.2, 0.2];
      for (let k = 0; k < bay.points.length; k += 3) {
        const p = pieceOf(island, bay.points[k] as number);
        const zone = finder.zoneAt(...p.at(p.deep + 34));
        const more = zone && FITS[zone];
        if (more) for (const [q, w] of more.entries()) weights[q] = (weights[q] as number) + w;
      }
      const [x, y] = pieceOf(island, bay.points[bay.points.length >> 1] as number).at(0);
      const seed = hash(city.thingSeed, Math.round(x), Math.round(y), 733);
      const sum = weights.reduce((a, b) => a + b, 0);
      let left = unit(hash(seed, 1, 1, 1)) * sum;
      const pick = weights.findIndex((w) => {
        left -= w;
        return left < 0;
      });
      const own: Bay = { ...bay, kind: KINDS[pick] ?? "towels", seed };
      const parts = weights.map((w) => w / sum);
      fits.set(own, parts);
      return own;
    }),
  );
  // Where the funfair is, there are people. And a city has one beach with towels at least.
  const fair = new Set(all.filter((bay) => hasFair(city.islands[bay.island] as Island, bay)));
  for (const bay of fair) bay.kind = "towels";
  // An island without a bridge does not count: with one more of those every other beach stays what it was.
  const own = all.filter((bay) => !city.islands[bay.island]?.far);
  const [best] = [...own].sort((a, b) => b.long * b.wide - a.long * a.wide);
  if (best && !own.some((b) => b.kind === "towels")) best.kind = "towels";
  for (const [k, kind] of KINDS.entries()) {
    if (own.length < ENOUGH || own.some((b) => b.kind === kind)) continue;
    // The one it fits best, but never the last one of another kind.
    const suits = (b: Bay) => fits.get(b)?.[k] ?? 0;
    const alone = (b: Bay) => own.every((o) => o === b || o.kind !== b.kind);
    const [other] = own
      .filter((b) => b !== best && !fair.has(b) && !alone(b))
      .sort((a, b) => suits(b) - suits(a));
    if (other) other.kind = kind;
  }
  known.set(city, all);
  return all;
}

/** Metres of a square, and how far out in the water something still lies on a beach. */
const [CELL, WADE] = [80, 5];
/** The land between two points of the shore next to each other, from the water to the road. */
interface Strip {
  bay: Bay;
  /** Both ends of it. */
  p: Piece;
  q: Piece;
  land: Poly;
}
const cells = new WeakMap<City, Map<number, Strip[]>>();
/** Those of all beaches, by the squares they lie in. */
function stripsOf(city: City): Map<number, Strip[]> {
  const old = cells.get(city);
  if (old) return old;
  const out = new Map<number, Strip[]>();
  for (const bay of baysOf(city)) {
    const island = city.islands[bay.island] as Island;
    for (const i of bay.points) {
      const [p, q] = [pieceOf(island, i), pieceOf(island, (i + 1) % island.shoreKind.length)];
      const corners = [p.at(-WADE), q.at(-WADE), q.at(q.deep), p.at(p.deep)];
      const [x, y] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
      const strip: Strip = { bay, p, q, land: { x, y, tag: [] } };
      const last = [Math.floor(Math.max(...x) / CELL), Math.floor(Math.max(...y) / CELL)] as const;
      for (let a = Math.floor(Math.min(...x) / CELL); a <= last[0]; a++) {
        for (let b = Math.floor(Math.min(...y) / CELL); b <= last[1]; b++) {
          const list = out.get(a * 1e5 + b);
          if (list) list.push(strip);
          else out.set(a * 1e5 + b, [strip]);
        }
      }
    }
  }
  cells.set(city, out);
  return out;
}
/** A spot on a beach: how many metres from the water, and the closest point of the shore. */
interface OnBeach {
  bay: Bay;
  p: Piece;
  inland: number;
}
/** The beach at a spot between the coast road and the sea. */
export function bayAt(city: City, x: number, y: number): OnBeach | null {
  const key = Math.floor(x / CELL) * 1e5 + Math.floor(y / CELL);
  for (const { bay, p, q, land } of stripsOf(city).get(key) ?? []) {
    if (!holds(land, x, y)) continue;
    // How far it is from one end to the other: the line from the water to the road there goes through it.
    const [[ax, ay], [bx, by]] = [p.at(0), q.at(0)];
    let [from, to] = [0, 1];
    const line = (t: number) => {
      const [ox, oy] = [p.ox + (q.ox - p.ox) * t, p.oy + (q.oy - p.oy) * t];
      const [ex, ey] = [x - ax - (bx - ax) * t, y - ay - (by - ay) * t];
      return { side: ex * oy - ey * ox, out: (ex * ox + ey * oy) / Math.sqrt(ox * ox + oy * oy) };
    };
    const first = line(0).side;
    for (let k = 0; k < 9; k++) {
      const half = (from + to) / 2;
      if (line(half).side > 0 === first > 0) from = half;
      else to = half;
    }
    return { bay, p: from < 0.5 ? p : q, inland: -line(from).out };
  }
  return null;
}

/** Metres from the water where the first grass of the dunes grows, with so much sand. */
export const duneFrom = (sand: number): number => sand * 0.45;
/** Whether a spot lies in the dunes, behind the open sand. */
export function inDunes(city: City, x: number, y: number): boolean {
  const at = bayAt(city, x, y);
  return at?.bay.kind === "dunes" && at.inland > duneFrom(at.p.sand) + 5;
}

/** Whether a sports field lies on a beach where nobody plays. */
export function isOffCourt(city: City, sport: number, x: number, y: number): boolean {
  if (sport !== SPORT.volleyball) return false;
  const at = bayAt(city, x, y);
  return at !== null && at.bay.kind !== "towels";
}
/** What people bring to a beach, and what a gardener plants there. */
const PEOPLE: readonly number[] = [
  ...[SPOT.towel, SPOT.parasol, SPOT.lounger, SPOT.lifeguard, SPOT.kiosk, SPOT.table, SPOT.palm],
  ...[SPOT.bench, SPOT.bush],
];
/** Whether something of the map does not belong on the kind of beach it is on. */
export function isOffBeach(city: City, spot: number, x: number, y: number): boolean {
  if (!PEOPLE.includes(spot)) return false;
  const at = bayAt(city, x, y);
  if (!at || at.bay.kind === "towels") return false;
  // Between the dunes and the sea somebody still lies in the sun, but not many.
  if (at.bay.kind !== "dunes" || (spot !== SPOT.towel && spot !== SPOT.parasol)) return true;
  if (at.inland > duneFrom(at.p.sand) + 4) return true;
  return unit(hash(at.bay.seed, Math.round(x), Math.round(y), 5)) < 0.4;
}
