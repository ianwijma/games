/** What every check of a map is, and what it needs of an island. */
import { polyAt } from "../map/lots";
import { Ways } from "../map/network";
import { area, centroid, type Poly } from "../map/poly";
import { ZONES, type ZoneName } from "../map/settings";
import type { Island } from "../map/types";

export interface Spot {
  x: number;
  y: number;
  /** How many metres you need to see for it. Only set for a whole island. */
  height?: number;
}
export interface Check {
  area: "Land" | "Roads" | "Zones" | "Places" | "Play";
  name: string;
  /** What it says about the game, for someone who never read the rules. */
  why: string;
  /** What this map has, and what it should have. */
  found: string;
  wanted: string;
  /** 0 to 1. */
  score: number;
  weight: number;
  /** A map that fails this one is no good, whatever the other numbers say. */
  must: boolean;
  /** Where it goes wrong, the worst first. */
  spots: Spot[];
}
export interface Score {
  /** 0 to 100, over everything that is not a must. */
  total: number;
  checks: Check[];
}

export const { round, hypot, min, max, abs } = Math;
export const percent = (part: number): string => `${round(part * 100)}%`;
export const mean = (list: number[]): number =>
  list.length === 0 ? 0 : list.reduce((a, b) => a + b, 0) / list.length;
export const median = (list: number[]): number => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};
/** 1 inside the range, and a straight line down to 0 at half of the limit outside it. */
export function within(value: number, low: number, high: number): number {
  if (value < low) return max(0, 1 - (low - value) / (low / 2));
  if (value > high) return max(0, 1 - (value - high) / (high / 2));
  return 1;
}
export const far = (a: Spot, b: Spot): number => hypot(a.x - b.x, a.y - b.y);
export const nearest = (from: Spot, list: Spot[]): number => {
  let best = Infinity;
  for (const s of list) best = min(best, far(from, s));
  return best;
};

/** What every check needs of an island, worked out once. */
export interface Land {
  island: Island;
  name: string;
  blocks: { p: Poly; zone: ZoneName; size: number; x: number; y: number }[];
  ways: Ways;
  /** The point of the road network in the middle of the city. */
  hub: number;
}

/** Parts of the island where people live and work. */
export const EMPTY: ZoneName[] = ["parks", "countryside", "airport"];

export function landOf(island: Island): Land {
  const blocks = Array.from({ length: island.blocks.kind.length }, (_, b) => {
    const p = polyAt(island.blocks, b);
    const [x, y] = centroid(p);
    return { p, zone: ZONES[island.blocks.kind[b] as number] as ZoneName, size: area(p), x, y };
  });
  const ways = new Ways(island.roads);
  let hub = 0;
  for (let k = 0; k < ways.count; k++) {
    if (far(at(ways, k), island) < far(at(ways, hub), island)) hub = k;
  }
  return { island, name: island.name, blocks, ways, hub };
}
export const at = (ways: Ways, k: number): Spot => ({ x: ways.x(k), y: ways.y(k) });

export type Finding = Omit<Check, "must" | "weight">;

/** Only one of every group of spots that lie close together. */
export function apart(spots: Spot[], gap: number): Spot[] {
  const out: Spot[] = [];
  for (const s of spots) {
    if (out.length >= 60) break;
    if (out.every((o) => far(o, s) > gap)) out.push(s);
  }
  return out;
}
