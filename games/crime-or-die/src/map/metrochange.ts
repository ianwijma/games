/**
 * Where metro lines meet: the stairs from one line to the one below it. Every way is tried and checked
 * against the trains and the platforms of all lines there, because they pass over and under each other.
 */
import {
  type Box,
  digPassage,
  findPassage,
  LEAST,
  type Stairs,
  TO_ROOM,
  wallsOf,
} from "./corridors";
import { HALF_METRO, inStation, onMap, SIDES, stairLong, TRAIN } from "./stations";
import type { Span, Station, StationFloor, StationSpot, StationWay } from "./types";

type Base = Pick<Station, "x" | "y" | "dx" | "dy" | "ground">;
export interface Change {
  /** The station the stairs start in. `ways` are in its own metres. */
  from: Station;
  ways: StationWay[];
  floors: StationFloor[];
  /** The lower line has one platform between its tracks, instead of one on both sides. */
  island: boolean;
  /** Metres along the lower platform, from its middle, where the stairs are. */
  taken: Span[];
}

/** The back wall of a platform beside the tracks. */
const WALL = 10.5;
/** Tracks of the lower line for an island and for two platforms, and the height of the platform. */
const LOWER = { island: 6.8, sides: 2.2, high: 1 };
/** Room over a train for the stairs themselves, and below the tracks for someone who walks there. */
const [OVER, UNDER] = [4.2, 2.6];

/** Every half metre of a way: where it is on the map, and how high. */
export function* stepsOf(
  from: Station,
  way: StationWay,
): Generator<[x: number, y: number, z: number]> {
  const [a0, b0, z0] = way.from;
  const [a1, b1, z1] = way.to;
  const len = Math.sqrt((a1 - a0) * (a1 - a0) + (b1 - b0) * (b1 - b0));
  const count = Math.max(1, Math.ceil(len * 2));
  for (let k = 0; k <= count; k++) {
    const t = k / count;
    const [x, y] = onMap(from, a0 + (a1 - a0) * t, b0 + (b1 - b0) * t);
    yield [x, y, from.ground + z0 + (z1 - z0) * t];
  }
}

/** Whether a way cuts through a train of a station, or through a platform that is not its own. */
function hits(from: Station, way: StationWay, s: Station, platforms: boolean): boolean {
  const wide = way.wide / 2 - 0.1;
  for (const [x, y, z] of stepsOf(from, way)) {
    const [a, b] = inStation(s, x, y);
    if (Math.abs(a) > HALF_METRO + 6) continue;
    const high = z - s.ground - s.rails;
    if (high > -UNDER && high < OVER && Math.abs(Math.abs(b) - s.apart) < TRAIN.half + wide) {
      return true;
    }
    if (!platforms) continue;
    for (const f of s.floors) {
      const up = z - s.ground - f.z;
      if (up < -0.6 || up > UNDER || b < f.b[0] - wide || b > f.b[1] + wide) continue;
      if (a > f.a[0] - wide && a < f.a[1] + wide) return true;
    }
  }
  return false;
}

/** The best way from one of these stations down to a line below them, or null when all are blocked. */
export function findChange(above: Station[], base: Base, depth: number): Change | null {
  // From the line right above it the stairs are the shortest.
  for (const from of [...above].reverse()) {
    const found = across(from, above, base, depth) ?? inside(from, above, base, depth);
    if (found) return found;
  }
  return null;
}

/** The lower station as far as it matters for a way down to it. */
const ghost = (base: Base, depth: number, apart: number): Station => ({
  ...base,
  stop: 0,
  line: 0,
  plan: "below",
  look: 0,
  rails: depth,
  apart,
  floors: [],
  ways: [],
  things: [],
});

/** How the lower line lies, seen from the upper one: the cosine and the sine of the corner. */
function corner(from: Station, base: Base): [number, number] {
  return [base.dx * from.dx + base.dy * from.dy, base.dy * from.dx - base.dx * from.dy];
}

/** Through the back wall of a platform, and then down along the middle of the one below. */
function across(from: Station, above: Station[], base: Base, depth: number): Change | null {
  if (from.apart !== LOWER.sides) return null;
  const [c, s] = corner(from, base);
  const steep = Math.abs(s);
  if (steep < 0.36) return null;
  const top = from.rails + LOWER.high;
  const foot = depth + LOWER.high;
  const platforms: Box = { a: [-HALF_METRO - 4, HALF_METRO + 4], b: [-WALL, WALL] };
  // Doors in the back wall, but not behind the stairs that come down from the hall.
  const stairs = from.ways.flatMap((w) =>
    w.kind === "stairs" && w.to[2] === top ? [Math.abs(w.from[0]), Math.abs(w.to[0])] : [],
  );
  const [first, last] = [Math.min(...stairs, 14), Math.max(...stairs, 14)];
  const free: Span[] = [
    [-first + 3.4, first - 3.4],
    [last + 3.4, HALF_METRO - 5],
    [5 - HALF_METRO, -last - 3.4],
  ];
  const walls = wallsOf(
    platforms,
    free.filter(([p, q]) => q > p),
    [],
  );
  for (const long of [stairLong(top - foot), (top - foot) * 1.75]) {
    // As close as a passage and its room fit, or a bit further along the lower platform.
    const least = (WALL + LEAST) / steep + TO_ROOM;
    for (const start of [least, least + 3, least + 6, least + 10]) {
      if (start + long > HALF_METRO - 3) continue;
      const change: Change = { from, ways: [], floors: [], island: true, taken: [] };
      for (const side of SIDES) {
        const way = s * side > 0 ? 1 : -1;
        const spot = (d: number, z: number): StationSpot => [c * way * d, s * way * d, z];
        const shaft: StationWay = {
          kind: "shaft",
          from: spot(start, top),
          to: spot(start + long, foot),
          wide: 3.6,
        };
        const down: Stairs = {
          at: [shaft.from[0], shaft.from[1]],
          ua: c * way,
          ub: s * way,
          long,
          up: top - foot,
        };
        const own = walls.filter((w) => w.nb === side);
        const built = [...from.ways, ...change.ways];
        const passage = findPassage(down, own, [platforms], built, top);
        if (!passage) continue;
        const dug = { floors: [], ways: [shaft] } as Pick<Change, "floors" | "ways">;
        digPassage(dug, down, passage, top);
        if (dug.ways.some((w) => above.some((o) => hits(from, w, o, o !== from)))) continue;
        change.ways.push(...dug.ways);
        change.floors.push(...dug.floors);
        change.taken.push([start, start + long]);
      }
      // One of the two is enough: they come out on the same platform.
      if (change.ways.length > 0) return change;
    }
  }
  return null;
}

/** Stairs that start in a platform and come out on the one below. For lines nearly side by side. */
function inside(from: Station, above: Station[], base: Base, depth: number): Change | null {
  const [c, s] = corner(from, base);
  const top = from.rails + LOWER.high;
  const foot = depth + LOWER.high;
  // Two platforms: the stairs lie next to the wall. One platform: in the middle of it.
  const two = from.apart === LOWER.sides;
  const row = two ? 8.4 : 0;
  const reach = two ? 13 : 11;
  let best: Change | null = null;
  let least = Infinity;
  for (const island of [true, false]) {
    // An island below is served by any stairs. Two platforms need stairs from both.
    if (!island && (!two || best)) continue;
    const lower = ghost(base, depth, island ? LOWER.island : LOWER.sides);
    for (const slope of [stairLong(top - foot), (top - foot) * 1.75]) {
      for (const way of SIDES) {
        for (let a = -reach; a <= reach; a += 0.5) {
          if (Math.abs(a + way * 7) > reach) continue;
          const end = a + way * slope;
          const b = Math.abs(row * c - end * s);
          if (Math.abs(end) > 40 || (island ? b > 3.3 : b < 5.3 || b > 9.3)) continue;
          const cost = Math.abs(end) + (slope < stairLong(top - foot) ? 5 : 0);
          if (cost >= least) continue;
          // The other platform has the same stairs, turned half round.
          const ways = (two ? SIDES : [1 as const]).map(
            (side): StationWay => ({
              kind: "stairs",
              from: [a * side, row * side, top],
              to: [end * side, row * side, foot],
              wide: 2.4,
            }),
          );
          const free = ways.filter(
            (w) => !hits(from, w, lower, false) && !above.some((o) => hits(from, w, o, o !== from)),
          );
          if (free.length < (island ? 1 : 2)) continue;
          least = cost;
          best = { from, ways: free, floors: [], island, taken: [[0, 16]] };
        }
      }
    }
  }
  return best;
}

/** Takes away what stands in the way of these stairs, at the top or at the foot. */
export function clearFor(s: Station, from: Station, ways: StationWay[]) {
  const spots = ways.flatMap((way) =>
    [...stepsOf(from, way)].flatMap(([x, y, z]) => {
      const [a, b] = inStation(s, x, y);
      return [{ a, b, z: z - s.ground, room: way.wide / 2 + 0.2 }];
    }),
  );
  s.things = s.things.filter(
    (t) =>
      !spots.some(
        ({ a, b, z, room }) =>
          z > t.z - 3 &&
          z < t.z + 2.6 &&
          a > t.a[0] - room &&
          a < t.a[1] + room &&
          b > t.b[0] - room &&
          b < t.b[1] + room,
      ),
  );
}
