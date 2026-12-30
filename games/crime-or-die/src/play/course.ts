/**
 * The lap in front of the race harbour (row 471): where it begins, the buoys in their order, and when somebody is past one. Found
 * from the map alone, so every device knows the same one. No screen.
 */
import { quaysOf } from "../map/quays";
import type { City } from "../map/types";

export interface Spot {
  x: number;
  y: number;
}
/** Something to pass: a buoy, or the line where it begins and ends. `ux` and `uy`: away from the middle of the lap. */
export interface Mark extends Spot {
  ux: number;
  uy: number;
  /** Metres that count on the inside of it, and on the outside. */
  inside: number;
  outside: number;
  /** Metres to it from the one before. */
  long: number;
}
export interface Course {
  /** The middle of the ring on the water where they wait, and which way they go from there. */
  start: Spot;
  dx: number;
  dy: number;
  /** In the order they pass them. The last one is the line. */
  marks: readonly Mark[];
  /** Metres of a lap, from mark to mark. */
  long: number;
  /** 1 or -1: which way round it goes. */
  turn: number;
}

/** Metres from the middle of the race harbour to the line, straight out to sea. See `raceCorner` in `map/quays.ts`. */
const OUT = 50;
/** Metres round its middle in which a boat waits for the start. */
export const RING = 15;
/** Whoever cuts a buoy by so many metres is still past it, and so far on the outside it counts too. */
const [CUTS, WIDE] = [14, 130] as const;

const known = new WeakMap<City, Course | null>();
/** Null: this city has no race harbour. */
export function courseOf(city: City): Course | null {
  const old = known.get(city);
  if (old !== undefined) return old;
  const course = make(city);
  known.set(city, course);
  return course;
}
function make(city: City): Course | null {
  const quay = quaysOf(city).find((q) => q.kind === "race");
  if (!quay || quay.lap.length < 3) return null;
  const start = { x: quay.x + quay.dx * OUT, y: quay.y + quay.dy * OUT };
  const spots: Spot[] = [...quay.lap.map(([x, y]) => ({ x, y })), start];
  const many = quay.lap.length;
  const [mx, my] = [0, 1].map((k) => {
    return quay.lap.reduce((sum, at) => sum + (at[k] as number), 0) / many;
  }) as [number, number];
  const marks = spots.map((at, k): Mark => {
    const before = spots[(k + spots.length - 1) % spots.length] as Spot;
    const far = Math.hypot(at.x - mx, at.y - my) || 1;
    const line = k === many;
    return {
      ...at,
      ...{ ux: (at.x - mx) / far, uy: (at.y - my) / far },
      // Behind the line lies the pontoon.
      ...{ inside: line ? 40 : CUTS, outside: line ? 34 : WIDE },
      long: Math.hypot(at.x - before.x, at.y - before.y),
    };
  });
  const [first, last] = [marks[0] as Mark, marks[many - 1] as Mark];
  const way = Math.hypot(first.x - last.x, first.y - last.y) || 1;
  const [a, b] = [marks[0] as Mark, marks[1] as Mark];
  return {
    start,
    ...{ dx: (first.x - last.x) / way, dy: (first.y - last.y) / way },
    marks,
    long: marks.reduce((sum, m) => sum + m.long, 0),
    turn: Math.sign(a.ux * b.uy - a.uy * b.ux) || 1,
  };
}

/** Whether somebody who went from one spot to another passed a mark, the right way round. */
export function passes({ turn }: Course, m: Mark, from: Spot, to: Spot): boolean {
  const [ax, ay, bx, by] = [from.x - m.x, from.y - m.y, to.x - m.x, to.y - m.y];
  // On which side of the line from the middle of the lap through the mark.
  const [was, is] = [(m.ux * ay - m.uy * ax) * turn, (m.ux * by - m.uy * bx) * turn];
  if (was > 0 || is <= 0) return false;
  const t = is === was ? 1 : -was / (is - was);
  const out = (ax + (bx - ax) * t) * m.ux + (ay + (by - ay) * t) * m.uy;
  return out > -m.inside && out < m.outside;
}

/** Which part of the way to the next mark somebody has behind them, from 0 to 1. */
export function partOf(m: Mark, { x, y }: Spot): number {
  return Math.min(0.999, Math.max(0, 1 - Math.hypot(m.x - x, m.y - y) / (m.long || 1)));
}
