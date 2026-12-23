/**
 * A sketch: the few lines a map is made from. You draw one, or a real place fills one in. Both end up
 * here, so a real place can be changed by hand afterwards, and the city maker knows only this.
 *
 * Metres; x runs east, y runs south, (0, 0) is the middle of the map.
 */
import { ZONES } from "../map/settings";
import type { Guess } from "./guess";

/** x, y, x, y… */
export type Ring = number[];
/** An outline, and then its holes. */
export type Shape = Ring[];

export interface SketchRoad {
  /** A `ROAD` value: 1 highway, 2 boulevard, 3 avenue, 4 street. */
  road: number;
  line: Ring;
}
export interface SketchArea {
  /** A place in `ZONES`. */
  zone: number;
  shape: Shape;
}
export interface SketchName {
  text: string;
  x: number;
  y: number;
}

export interface Sketch {
  name: string;
  width: number;
  height: number;
  /**
   * What an empty map is. On land the map stops at a hard edge, with a roadblock on every road that
   * runs over it. In water you draw the land yourself, and the sea goes on for ever.
   */
  base: "land" | "water";
  roads: SketchRoad[];
  /** Later ones lie on top of earlier ones. */
  areas: SketchArea[];
  /** On a map of land: water. On a map of water: land. */
  cuts: Shape[];
  beaches: Shape[];
  names: SketchName[];
  /** What a block without a drawn zone probably is, from the real buildings there. */
  guess?: Guess;
  /** Who has to be thanked for the data. Shown on the map. */
  credit?: string;
}

/** What a map may be at most, in metres. Bigger ones take too long for a phone. */
export const LIMIT = { least: 400, most: 10_000 } as const;

export const emptySketch = (
  width = 2400,
  height = 2400,
  base: Sketch["base"] = "land",
): Sketch => ({
  name: "New map",
  width,
  height,
  base,
  roads: [],
  areas: [],
  cuts: [],
  beaches: [],
  names: [],
});

/** Leaves out the points that hardly change a line: none moves by more than `off` metres. */
export function simpler(line: Ring, off: number): Ring {
  const n = line.length / 2;
  if (n < 3) return line;
  const at = (i: number): [number, number] => [line[i * 2] as number, line[i * 2 + 1] as number];
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const todo: [number, number][] = [[0, n - 1]];
  while (todo.length > 0) {
    const [a, b] = todo.pop() as [number, number];
    const [ax, ay] = at(a);
    const [bx, by] = at(b);
    const [ex, ey] = [bx - ax, by - ay];
    const long = ex * ex + ey * ey;
    let worst = off * off;
    let pick = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = at(i);
      const t = long === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / long));
      const [dx, dy] = [ax + ex * t - x, ay + ey * t - y];
      const d = dx * dx + dy * dy;
      if (d <= worst) continue;
      worst = d;
      pick = i;
    }
    if (pick < 0) continue;
    keep[pick] = 1;
    todo.push([a, pick], [pick, b]);
  }
  const out: Ring = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(...at(i));
  return out;
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isRing = (v: unknown, least: number): v is Ring =>
  Array.isArray(v) && v.length % 2 === 0 && v.length >= least * 2 && v.every(isNumber);
const isShape = (v: unknown): v is Shape =>
  Array.isArray(v) && v.length > 0 && v.every((r) => isRing(r, 3));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const record = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
const clampSize = (v: unknown): number =>
  isNumber(v) ? Math.min(LIMIT.most, Math.max(LIMIT.least, Math.round(v))) : 2400;

/** A sketch from a file someone picked. Null when it is something else; broken parts are left out. */
export function readSketch(text: string): Sketch | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const v = record(raw);
  if (v.kind !== "crime-or-die-sketch") return null;
  const zoneOk = (zone: unknown): zone is number =>
    isNumber(zone) && Number.isInteger(zone) && zone >= 0 && zone < ZONES.length;
  const { cell, across, zones } = record(v.guess);
  const guess =
    isNumber(cell) && cell >= 10 && isNumber(across) && across >= 1
      ? { cell, across, zones: list(zones).map((zone) => (zoneOk(zone) ? zone : -1)) }
      : undefined;
  return {
    name: typeof v.name === "string" ? v.name.slice(0, 60) : "Map",
    width: clampSize(v.width),
    height: clampSize(v.height),
    base: v.base === "water" ? "water" : "land",
    roads: list(v.roads).flatMap((r) => {
      const { road, line } = record(r);
      return isNumber(road) && [1, 2, 3, 4].includes(road) && isRing(line, 2)
        ? [{ road, line }]
        : [];
    }),
    areas: list(v.areas).flatMap((a) => {
      const { zone, shape } = record(a);
      return zoneOk(zone) && isShape(shape) ? [{ zone, shape }] : [];
    }),
    cuts: list(v.cuts).filter(isShape),
    beaches: list(v.beaches).filter(isShape),
    names: list(v.names).flatMap((n) => {
      const { text: name, x, y } = record(n);
      return typeof name === "string" && isNumber(x) && isNumber(y)
        ? [{ text: name.slice(0, 60), x, y }]
        : [];
    }),
    ...(guess ? { guess } : {}),
    ...(typeof v.credit === "string" ? { credit: v.credit.slice(0, 200) } : {}),
  };
}

export const writeSketch = (s: Sketch): string =>
  JSON.stringify({ kind: "crime-or-die-sketch", version: 1, ...s });
