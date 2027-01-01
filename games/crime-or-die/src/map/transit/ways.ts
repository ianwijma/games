/** The best way over the roads for a tram, an elevated train or a bus. */
import { type Drive, drivable, tooTight } from "../bends";
import type { Point } from "../extras";
import { TRAM_HALF } from "../tramstop";
import { ROAD } from "../types";
import type { OnRoad } from "./drive";
import type { Planner } from "./planner";

/** How wide a bend is. Trams get round tight street corners, an elevated train needs more room. */
const BENDS: Record<OnRoad, Drive> = {
  tram: { spare: TRAM_HALF + 0.2, least: 10, most: 26 },
  express: { spare: 1, least: 14, most: 34 },
  bus: { spare: 1, least: 8, most: 11 },
};
/** No rails go round a corner tighter than this. A bit more than what a tram and a train can take. */
const TIGHTEST = { tram: 6.5, express: 11.5 };

/** How much a line wants to run over a road, per class, lower is better. */
const TASTE: Record<OnRoad, number[]> = {
  tram: [Infinity, 3.2, 0.8, 1, Infinity],
  express: [Infinity, 0.75, 0.85, 2.4, Infinity],
  // A street here is one along a storm channel. The small streets are no part of the network.
  bus: [Infinity, 2.4, 0.95, 1, 1.8],
};
/** The narrowest road each fits on, in metres. */
const ROOM: Record<OnRoad, number> = { tram: 14, express: 14, bus: 5 };

/** What one metre of this piece of road costs for a line. */
function costOf(planner: Planner, system: OnRoad, e: number): number {
  const road = planner.ways.road(e);
  if ((planner.o.widths[road] as number) < ROOM[system]) return Infinity;
  let cost = (TASTE[system][road] as number) * (planner.steep[e] as number);
  // A highway on legs has no room for rails, below it or above it. They only cross it.
  if (system !== "bus" && road === ROAD.highway && planner.o.settings.viaducts === true) cost *= 9;
  // Lines share their way through the middle, as in a real city.
  if (system !== "bus" && (planner.busy[system][e] as number) > 0) cost *= 0.7;
  if (system === "tram" && (planner.busy.express[e] as number) > 0) cost *= 3.5;
  return cost;
}

/** The points of the cheapest way along all these points, without going the same way back. */
export function wayThrough(
  planner: Planner,
  system: OnRoad,
  via: number[],
  more: (e: number) => number = () => 1,
): number[] {
  const used = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i + 1 < via.length; i++) {
    const part = planner.ways.route(
      via[i] as number,
      via[i + 1] as number,
      (e) => costOf(planner, system, e) * more(e) * (used.has(e) ? 9 : 1),
    );
    if (part.length === 0) return out;
    for (let k = 0; k + 1 < part.length; k++) {
      used.add(planner.ways.between(part[k] as number, part[k + 1] as number));
    }
    out.push(...(out.length > 0 ? part.slice(1) : part));
  }
  // Where it still turns round on the spot, that bit goes.
  for (let i = 1; i + 1 < out.length; ) {
    if (out[i - 1] === out[i + 1]) {
      out.splice(i, 2);
      i = Math.max(1, i - 1);
    } else i++;
  }
  return out;
}

/** A way over the roads as vehicles drive it, with a bend on every corner. */
export function driven(planner: Planner, system: OnRoad, way: number[]): Point[] {
  const { ways } = planner;
  const half = (a: number | undefined, b: number | undefined) =>
    a === undefined || b === undefined
      ? 99
      : (planner.o.widths[ways.road(ways.between(a, b))] as number) / 2;
  return drivable(
    way.map((k, i) => ({
      at: [ways.x(k), ways.y(k)],
      half: Math.min(half(way[i - 1], k), half(k, way[i + 1])),
    })),
    BENDS[system],
  );
}

/**
 * The cheapest way that rails can follow. Where a corner is too tight for them, the streets at that
 * corner cost more, and it looks for another way round.
 */
export function smooth(planner: Planner, system: "tram" | "express", via: number[]): number[] {
  const { ways } = planner;
  const dear = new Map<number, number>();
  let [best, widest]: [number[], number] = [[], -1];
  for (let tries = 0; tries < 10; tries++) {
    const way = wayThrough(planner, system, via, (e) => dear.get(e) ?? 1);
    const tight = tooTight(driven(planner, system, way).flat(), TIGHTEST[system]);
    if (!tight) return way;
    if (tight.radius > widest) [best, widest] = [way, tight.radius];
    // The corner it belongs to, and the streets on both sides of it.
    const off = (k: number) => {
      const [dx, dy] = [ways.x(k) - tight.x, ways.y(k) - tight.y];
      return dx * dx + dy * dy;
    };
    let near = 1;
    for (let i = 1; i + 1 < way.length; i++) {
      if (off(way[i] as number) < off(way[near] as number)) near = i;
    }
    for (const i of [near - 1, near]) {
      const [a, b] = [way[i], way[i + 1]];
      if (a === undefined || b === undefined) continue;
      const e = ways.between(a, b);
      dear.set(e, (dear.get(e) ?? 1) * 5);
    }
  }
  return best;
}
