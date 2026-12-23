/**
 * What all stations share: how they are put together from floors, stairs and things, how the rails run
 * through them, and where you can walk. The plans themselves are in `metrostation.ts`,
 * `overstation.ts` and `tramstop.ts`. They come from docs/crime-or-die/research/26 and 27.
 */
import { clamp } from "./num";
import { DEEPEST } from "./settings";
import { heightAt } from "./terrain";
import type {
  Kerbside,
  Span,
  Station,
  StationFloor,
  StationSpot,
  StationThing,
  StationWay,
  System,
  Terrain,
  Transit,
  TransitLine,
} from "./types";

/** Half the length of a platform, and how high it lies above the rails. */
export const PLATFORM: Record<Exclude<System, "bus">, { half: number; high: number }> = {
  metro: { half: 55, high: 1 },
  express: { half: 42, high: 0.8 },
  tram: { half: 18, high: 0.3 },
};
export const HALF_METRO = PLATFORM.metro.half;
/** The two tracks between stations: metres from the middle of the line to the middle of each. */
export const APART: Record<Exclude<System, "bus">, number> = {
  metro: 2.2,
  express: 1.9,
  tram: 1.675,
};
/** From the kerb to the middle of the stairs on the pavement. */
export const INLAND = 1.6;
/** A train is this high and, from the middle of its track, this wide. */
export const TRAIN = { high: 3.8, half: 1.6 };

/**
 * Colours and materials. No two stations next to each other have the same. The list says what they
 * are; what that looks like is up to whoever draws them.
 */
export const STATION_LOOKS = {
  metro: [
    "palace",
    "ribs",
    "cave",
    "white-tile",
    "steel-forest",
    "clean",
    "pop",
    "giants",
    "concrete",
    "little",
    "domes",
    "coffers",
    "garden",
    "one-colour",
  ],
  express: ["iron", "glass", "timber", "brick", "white"],
  tram: ["steel", "round", "green", "yellow"],
} as const;

/** Metres of floor a stair takes for this much height, landings included. Long ones are escalators. */
export const stairLong = (up: number): number => up * (up > 12 ? 1.75 : 2.1);

export const span = (p: number, q: number): Span => (p < q ? [p, q] : [q, p]);
export const SIDES = [1, -1] as const;

/** One station in the making. */
export class Build {
  readonly floors: StationFloor[] = [];
  readonly ways: StationWay[] = [];
  readonly things: StationThing[] = [];

  floor(kind: StationFloor["kind"], a: Span, b: Span, z: number) {
    this.floors.push({ kind, a, b, z });
  }
  way(kind: StationWay["kind"], from: StationSpot, to: StationSpot, wide: number, kerb?: number) {
    this.ways.push({ kind, from, to, wide, ...(kerb === undefined ? {} : { kerb }) });
  }
  thing(kind: StationThing["kind"], a: Span, b: Span, z: number) {
    this.things.push({ kind, a, b, z });
  }
  /** Something small around a spot. */
  put(kind: StationThing["kind"], a: number, b: number, z: number, long: number, wide: number) {
    this.thing(kind, [a - long / 2, a + long / 2], [b - wide / 2, b + wide / 2], z);
  }
  /** Once for every corner: before and after the middle, left and right. */
  corners(build: (a: 1 | -1, b: 1 | -1) => void) {
    for (const a of SIDES) for (const b of SIDES) build(a, b);
  }
  /** Columns in a straight row, always as far apart, except where something else is. */
  row(
    kind: "column" | "pylon",
    b: number,
    [from, to]: Span,
    gap: number,
    z: number,
    [long, wide]: readonly [number, number],
    free: (a: number) => boolean = () => true,
  ) {
    const count = Math.floor((to - from) / gap);
    const start = (from + to - count * gap) / 2;
    for (let k = 0; k <= count; k++) {
      const a = start + k * gap;
      if (free(a)) this.put(kind, a, b, z, long, wide);
    }
  }
}

/** Where a spot on the map lies in a station: metres along the line and to its left. */
export function inStation(
  s: Pick<Station, "x" | "y" | "dx" | "dy">,
  x: number,
  y: number,
): [a: number, b: number] {
  const [ex, ey] = [x - s.x, y - s.y];
  return [ex * s.dx + ey * s.dy, ey * s.dx - ex * s.dy];
}

/** And the other way round: where a spot in a station lies on the map. */
export function onMap(
  s: Pick<Station, "x" | "y" | "dx" | "dy">,
  a: number,
  b: number,
): [x: number, y: number] {
  return [s.x + a * s.dx - b * s.dy, s.y + a * s.dy + b * s.dx];
}

/**
 * The top of the stairs on the pavement. `way` 1: the open end looks at the crossing the station is at,
 * as it mostly does. -1: the other way round.
 */
export function mouthOf(s: Station, k: Kerbside, terrain: Terrain, half: number, way: 1 | -1) {
  const to = ((s.x - k.x) * k.dx + (s.y - k.y) * k.dy < 0 ? -1 : 1) * way;
  const [ux, uy] = [k.dx * to, k.dy * to];
  const [x, y] = [k.x + ux * half - k.dy * INLAND, k.y + uy * half + k.dx * INLAND];
  const [a, b] = inStation(s, x, y);
  return {
    a,
    b,
    /** Which way it goes down. */
    da: -(ux * s.dx + uy * s.dy),
    db: -(uy * s.dx - ux * s.dy),
    z: heightAt(terrain, x, y) - s.ground,
  };
}

/** The first metres of a stair need a hole in the floor above them. */
const HOLE = 6.3;

/** The holes in a floor for the stairs that go down through it: along the line, and across. */
export function holesIn(floor: StationFloor, ways: StationWay[]): { a: Span; b: Span }[] {
  return ways.flatMap(({ kind, from, to, wide }) => {
    if (kind !== "stairs") return [];
    const [top, foot] = from[2] > to[2] ? [from, to] : [to, from];
    if (Math.abs(top[2] - floor.z) > 0.3 || top[2] - foot[2] < 1) return [];
    const [a, b] = [top[0], top[1]];
    if (a < floor.a[0] || a > floor.a[1] || b < floor.b[0] || b > floor.b[1]) return [];
    const on = foot[0] > a ? 1 : -1;
    const long = Math.min(HOLE, Math.abs(foot[0] - a));
    return [{ a: span(a, a + on * long), b: [b - wide / 2 - 0.15, b + wide / 2 + 0.15] as Span }];
  });
}

/** A floor without its holes: level pieces that together are all you can stand on. */
export function piecesOf(
  floor: StationFloor,
  holes: { a: Span; b: Span }[],
): { a: Span; b: Span }[] {
  const cuts = [...floor.a, ...holes.flatMap((h) => h.a)]
    .map((a) => clamp(a, ...floor.a))
    .sort((p, q) => p - q);
  const out: { a: Span; b: Span }[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a0, a1] = [cuts[i] as number, cuts[i + 1] as number];
    if (a1 - a0 < 0.01) continue;
    let from = floor.b[0];
    const own = holes
      .filter((h) => h.a[0] < a1 - 0.005 && h.a[1] > a0 + 0.005)
      .sort((p, q) => p.b[0] - q.b[0]);
    for (const h of own) {
      if (h.b[0] > from) out.push({ a: [a0, a1], b: [from, h.b[0]] });
      from = Math.max(from, h.b[1]);
    }
    if (from < floor.b[1]) out.push({ a: [a0, a1], b: [from, floor.b[1]] });
  }
  return out;
}

/** From 0 to 1 without a jolt at the ends. */
const soft = (t: number): number => t * t * (3 - 2 * t);

/** One station on a line, as the rails see it. */
interface Halt {
  at: number;
  station: Station;
}

/**
 * How the rails lie from one end of a line to the other. In a station they are level and as far apart
 * as the platforms need. Before and after it they go back to normal, and follow the ground.
 */
export function railsOf(
  path: Float32Array,
  long: number,
  halts: Halt[],
  system: Exclude<System, "bus">,
  /** Without a station: how high above the street, or how deep below it. */
  high: number,
  terrain: Terrain,
): Float32Array {
  const level = PLATFORM[system].half + (system === "tram" ? 7 : 5);
  /** Metres to spread the tracks for an island, and to get up or down. */
  const [spread, climb] = system === "metro" ? [75, 90] : system === "express" ? [60, 40] : [26, 1];
  const list = [...halts].sort((a, b) => a.at - b.at);
  const spots = new Set<number>([0, long]);
  const reach = level + Math.max(spread, climb);
  for (const { at } of list) {
    for (let d = level; d <= reach + 6; d += 6) for (const s of SIDES) spots.add(at + s * d);
  }
  for (let d = 24; d < long; d += 24) {
    if (list.every((h) => Math.abs(h.at - d) > reach)) spots.add(d);
  }
  const out: number[] = [];
  let [i, run] = [0, 0];
  const place = (d: number): [number, number] => {
    for (;;) {
      const [ax, ay] = [path[i] as number, path[i + 1] as number];
      const [ex, ey] = [(path[i + 2] as number) - ax, (path[i + 3] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (run + len >= d || i + 5 >= path.length) {
        const t = len > 0 ? clamp((d - run) / len, 0, 1) : 0;
        return [ax + ex * t, ay + ey * t];
      }
      run += len;
      i += 2;
    }
  };
  let last = -1;
  for (const d of [...spots].filter((v) => v >= 0 && v <= long).sort((a, b) => a - b)) {
    if (d - last < 0.05) continue;
    last = d;
    const [x, y] = place(d);
    const free = heightAt(terrain, x, y) + high;
    if (list.length === 0) {
      out.push(d, free, APART[system]);
      continue;
    }
    const near = list.reduce((p, q) => (Math.abs(q.at - d) < Math.abs(p.at - d) ? q : p));
    const other = Math.min(...list.map((h) => (h === near ? Infinity : Math.abs(h.at - near.at))));
    const off = Math.max(0, Math.abs(near.at - d) - level);
    // Two stations close to each other share the way between them.
    const room = Math.max(1, other / 2 - level);
    const part = (metres: number) => 1 - soft(clamp(off / Math.min(metres, room), 0, 1));
    const { station } = near;
    const own = station.ground + station.rails;
    out.push(
      d,
      free + (own - free) * part(climb),
      APART[system] + (station.apart - APART[system]) * part(spread),
    );
  }
  return Float32Array.from(out);
}

/** The station of a line at a stop. For an elevated line that is the one all its lines share. */
export const stationAt = (t: Transit, stop: number, line: number): Station | undefined =>
  t.stations.find((s) => s.stop === stop && s.line === line) ??
  (t.lines[line]?.system === "metro" ? undefined : t.stations.find((s) => s.stop === stop));

/** How many metro lines lie above this one. Each has a depth of its own, so they never meet. */
function layerOf(line: TransitLine, lines: TransitLine[]): number {
  const metros = lines.filter((l) => l.system === "metro");
  const own = metros.filter((l) => l.name !== "X").indexOf(line);
  const sea = metros.some((l) => l.name === "X") ? 1 : 0;
  // The line to the next island lies as deep on both sides of the water, right below the first one.
  return line.name === "X" ? 1 : own <= 0 ? 0 : sea + own;
}

/** How deep the rails of a metro line lie below the street. */
export const depthOf = (line: TransitLine, lines: TransitLine[]): number =>
  -11 - 5 * layerOf(line, lines);

/** On which floor you see what drives on a line. See `LEVELS`. */
export function floorOfLine(line: TransitLine, lines: TransitLine[]): number {
  if (line.system === "metro") return Math.max(DEEPEST, -2 - layerOf(line, lines));
  return line.system === "express" ? 2 : 0;
}
