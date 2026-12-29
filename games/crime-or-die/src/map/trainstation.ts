/**
 * The stations of the railway, down in its cutting. Over the tracks lies a deck at the height of the street, from the one
 * side to the other, with stairs down to every platform. So nobody has to cross a track. The plans come from research 27,
 * part C: the island with a bridge over it, and the hall over many tracks. How deep the rails lie: `climbAt`.
 */
import { pointAt } from "./along";
import { clamp } from "./num";
import { APART, Build, PLATFORM, SIDES, span, stairLong } from "./stations";
import { RAIL_STRIDE, type Span, type Station, type StationPlan } from "./types";

/** How deep the rails lie below the street in the cutting, and how high above it in the middle of the sea. */
export const [DEEP, HIGH] = [5, 5.5];
/** Metres up for every metre along, and over how many metres that begins. */
const [STEEP, SOFT] = [0.058, 30];
/** The rails cross the sea at this height at least, so there the cutting ends. */
const ABOVE_SEA = -0.4;

/** How high the rails lie, so many metres past the spot where they begin to climb. */
export function climbAt(metres: number): number {
  if (metres <= 0) return -DEEP;
  const long = metres < SOFT ? (metres * metres) / (2 * SOFT) : metres - SOFT / 2;
  return Math.min(HIGH, long * STEEP - DEEP);
}
/** Metres from there to where the cutting ends, and the bridge begins. */
export const CLIMB = (ABOVE_SEA + DEEP) / STEEP + SOFT / 2;

/** What the line needs to know of its cutting. */
export interface RailInput {
  /** x, y in pairs, from the buffers to the middle of the sea. */
  path: Float32Array;
  /** How many metres along it the rails begin to climb. */
  climbs: number;
  /** Half the width of the cutting as it was drawn, and from its middle to the kerb of the road beside it. */
  half: number;
  kerb: number;
  /**
   * The map is bent after everything on it was laid out. So a metre across the cutting is a bit more or less in the end: from 0.7
   * to 1.25, so many metres along the line, on the left (1) or the right of it.
   */
  real(d: number, side: 1 | -1): number;
  /** The main island, with the big station, and what the other one is called. */
  main: boolean;
  to: string;
  /** From how many metres to how many a road goes over it, or a ramp goes down. */
  busy: Span[];
}

/** Half the width of a platform between two tracks, and from its middle to the middle of the track. */
const [WIDE, TRACK] = [4, 5.65];
/** From the middle of one of those platforms to the next, in the big station. */
const NEXT = 15.3;
/** Half of how long the deck is, along the line: of a stop, and of the big hall. */
const DECK = { halt: 2.5, central: 13 };
/** Metres that a deck reaches past the edge of the cutting. */
export const ASHORE = 3;
/** Metres past a platform where the buffers stand. */
const BUFFER = 5;

/** The floor, the stairs, a roof and what else is on one platform. `b`: its middle. */
function platform(o: Build, b: number, deck: number, ways: readonly (1 | -1)[]) {
  const { half, high } = PLATFORM.train;
  const z = high - DEEP;
  const long = stairLong(-z);
  o.floor("platform", [-half, half], [b - WIDE, b + WIDE], z);
  for (const s of ways) o.way("stairs", [s * deck, b, 0], [s * (deck + long), b, z], 2.8);
  const foot = deck + long + 2;
  for (const s of SIDES) {
    o.thing("roof", span(s * (foot + 1), s * (half - 6)), [b - 3.3, b + 3.3], z + 3.3);
    o.row("column", b, span(s * (foot + 2), s * (half - 8)), 9, z, [0.35, 0.35]);
    for (const a of [foot + 6.5, foot + 15.5]) {
      if (a < half - 8) o.put("bench", s * a, b, z, 2.6, 1.2);
    }
    // Not right before the stairs, or you walk into it.
    o.put("board", s * (foot + 11), b, z, 2.6, 0.3);
  }
}

/** One end of the deck: on which side of the line, and which of `Transit.kerbs` it comes out at. */
export interface WayIn {
  side: 1 | -1;
  kerb: number;
}

/** From the middle of a cutting to its edge, on the left of the line and on the right. */
export type Edges = readonly [left: number, right: number];

/** The deck over the tracks, from edge to edge, with a railing where no stairs begin. */
function deck(
  o: Build,
  wide: number,
  [left, right]: Edges,
  ends: readonly WayIn[],
  stairs: readonly { s: 1 | -1; b: number }[],
) {
  const edge = (side: 1 | -1) => (side > 0 ? left : right);
  o.floor("hall", [-wide, wide], [-right, left], 0);
  for (const { side, kerb } of ends) {
    const far = edge(side);
    o.way("bridge", [0, side * (far + ASHORE), 0], [0, side * (far - 0.4), 0], wide * 2, kerb);
  }
  for (const side of SIDES) {
    if (ends.some((e) => e.side === side)) continue;
    o.thing("fence", [-wide, wide], span(side * edge(side), side * (edge(side) - 0.15)), 0);
  }
  for (const s of SIDES) {
    const gaps = stairs
      .filter((w) => w.s === s)
      .map(({ b }): Span => [b - 1.5, b + 1.5])
      .sort((p, q) => p[0] - q[0]);
    let from = -right;
    for (const [b0, b1] of [...gaps, [left, left] as Span]) {
      if (b0 - from > 0.3)
        o.thing("fence", span(s * (wide - 0.1), s * (wide + 0.05)), [from, b0], 0);
      from = b1;
    }
  }
}

const buffers = (o: Build, tracks: readonly number[]) => {
  for (const b of tracks) o.put("buffer", -PLATFORM.train.half - BUFFER, b, -DEEP, 1.2, 2.6);
};

/** One car of a train: metres long and wide, how high its floor lies above the rails, and its roof above that. */
export const COACH = { long: 20, wide: 3, floor: 0.4, high: 3.5 };
/** A wagon with a container on it, and between two of them. */
const WAGON = { long: 14, wide: 2.8 };
const GAP = 0.5;

/** Trains that wait on two of the spare tracks, against the buffers: one for people, and a few wagons with goods. */
function parked(o: Build, train: number, goods: number) {
  const from = -PLATFORM.train.half - 1;
  const { long, wide } = COACH;
  for (let k = 0; k < 4; k++) {
    o.put("coach", from + long * (k + 0.5), train, -DEEP, long - GAP, wide);
  }
  for (let k = 0; k < 5; k++) {
    const at = from + WAGON.long * (k + 0.5);
    o.put("wagon", at, goods, -DEEP, WAGON.long - GAP * 2, WAGON.wide);
  }
}

/** Metres between the last track or platform of the big station and the wall. */
const BESIDE_WALL = 0.5;

/** One stop of the railway. `edges`: of the cutting right there. Its middle lies on the line, and `a` runs towards the sea. */
export function digTrainStop(
  plan: Extract<StationPlan, "halt" | "terminus" | "central">,
  base: Pick<Station, "stop" | "line" | "x" | "y" | "dx" | "dy" | "ground">,
  edges: Edges,
  ends: readonly WayIn[],
): Station {
  const o = new Build();
  const wide = plan === "central" ? DECK.central : DECK.halt;
  /** The spare tracks, on each side of the line. */
  const spare: number[] = [];
  if (plan === "central") {
    const [left, right] = edges;
    // As many platforms and tracks as there is room for.
    const room = Math.min(left, right) - BESIDE_WALL;
    const middles = room > NEXT + WIDE ? [0, NEXT, -NEXT] : [0];
    spare.push(NEXT - TRACK);
    if (room > NEXT + TRACK + COACH.wide / 2) spare.push(NEXT + TRACK);
    for (const b of middles) platform(o, b, wide, SIDES);
    deck(
      o,
      wide,
      edges,
      ends,
      middles.flatMap((b) => SIDES.map((s) => ({ s, b }))),
    );
    buffers(
      o,
      SIDES.flatMap((s) => [TRACK, ...spare].map((b) => b * s)),
    );
    parked(o, NEXT - TRACK, -(spare[spare.length - 1] as number));
    // On the big deck people wait, buy a ticket and get something to eat.
    for (const s of SIDES) {
      const edge = s > 0 ? left : right;
      o.put("kiosk", 0, s * 9.5, 0, 6, 3.4);
      o.put("machine", -8, s * 6.5, 0, 0.9, 2.2);
      o.put("board", 8, s * 7.6, 0, 0.3, 3);
      for (const a of [-4, 4]) o.put("bench", a, s * Math.min(17, edge - 4), 0, 2.6, 1.2);
      o.put("gates", 0, s * (edge - 2), 0, 1.2, 6);
    }
    o.thing("roof", [-wide + 1, wide - 1], [-right + 3, left - 3], 4.6);
    for (const s of SIDES) {
      for (const b of [-right + 5, -8, 8, left - 5])
        o.put("column", s * (wide - 2.5), b, 0, 0.6, 0.6);
    }
  } else {
    const ways = plan === "terminus" ? SIDES : ([1] as const);
    platform(o, 0, wide, ways);
    deck(
      o,
      wide,
      edges,
      ends,
      ways.map((s) => ({ s, b: 0 })),
    );
    if (plan === "terminus") buffers(o, [TRACK, -TRACK]);
    // Along the railing that has no stairs in it, so you can walk past.
    for (const s of SIDES) {
      o.put("machine", -1.9, s * 4.4, 0, 0.8, 1.8);
      o.put("board", -2.1, s * 8, 0, 0.3, 2.6);
    }
  }
  const { floors, ways, things } = o;
  const sidings =
    plan === "central" ? { sidings: SIDES.flatMap((s) => spare.map((b) => s * b)) } : {};
  return { ...base, plan, look: 0, rails: -DEEP, apart: TRACK, ...sidings, floors, ways, things };
}

/** Metres from the buffers to where the line starts. */
const BEFORE = 1.5;
/** Metres between two stops, about, and how far one may move to find room. */
const [EVERY, MOVES] = [800, 260];

/** How many metres along the line the stops are. The first one is the end of the line. */
export function stopsAt({ climbs, busy }: Pick<RailInput, "climbs" | "busy">): number[] {
  const { half } = PLATFORM.train;
  const first = half + BUFFER + BEFORE;
  const last = climbs - half - 40;
  // Its deck and the stairs stay clear of every road and every ramp. The platform can lie below a road.
  const free = (d: number): boolean =>
    busy.every(([from, to]) => d + 14 < from || d - 6 > to) && d < last;
  const out = [first];
  const count = Math.floor((last - first) / EVERY);
  for (let k = 1; k <= count; k++) {
    const goal = first + ((last - first) * k) / (count + 0.35);
    for (let off = 0; off <= MOVES; off += 5) {
      const at = [goal - off, goal + off].find(
        (d) => free(d) && d - (out[out.length - 1] as number) > EVERY * 0.5,
      );
      if (at === undefined) continue;
      out.push(at);
      break;
    }
  }
  return out;
}

/** Metres past the end of a platform over which the line is dead straight, and from the middle to where it lies as it did. */
const [STRAIGHT, AS_BEFORE] = [8, 135];

/** The line with a straight piece at every stop, or the trains would cut off the ends of a platform. */
export function straightened(path: Float32Array, stops: readonly number[]): Float32Array {
  const { half } = PLATFORM.train;
  const out = Float32Array.from(path);
  /** Through the middle of every stop, the way the line runs from one end of its platform to the other. */
  const lines = stops.map((at) => {
    const [x, y] = pointAt(path, at);
    const [[ax, ay], [bx, by]] = [pointAt(path, at - half), pointAt(path, at + half)];
    const len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)) || 1;
    return { at, x, y, dx: (bx - ax) / len, dy: (by - ay) / len };
  });
  let run = 0;
  for (let i = 0; i < path.length; i += 2) {
    const [px, py] = [path[i] as number, path[i + 1] as number];
    if (i > 0) {
      const [ex, ey] = [px - (path[i - 2] as number), py - (path[i - 1] as number)];
      run += Math.sqrt(ex * ex + ey * ey);
    }
    for (const { at, x, y, dx, dy } of lines) {
      const off = Math.abs(run - at);
      if (off >= AS_BEFORE) continue;
      const along = (px - x) * dx + (py - y) * dy;
      const t = clamp((off - half - STRAIGHT) / (AS_BEFORE - half - STRAIGHT), 0, 1);
      const keep = t * t * (3 - 2 * t);
      const [sx, sy] = [x + dx * along, y + dy * along];
      [out[i], out[i + 1]] = [sx + (px - sx) * keep, sy + (py - sy) * keep];
    }
  }
  return out;
}

/** Metres between two piers in the sea, and how high the rails lie at the first one. */
const [PIERS, FIRST_PIER] = [34, 0.6];
/** Half the width of the bridge over the sea. */
export const SEA_BRIDGE = 4.4;

/** What carries the bridge, as in `TransitLine.legs`. */
export function piersOf(path: Float32Array, rails: Float32Array): Float32Array {
  const out: number[] = [];
  let next = 0;
  for (let i = 0; i < rails.length; i += RAIL_STRIDE) {
    const [d, high] = [rails[i] as number, rails[i + 1] as number];
    if (high < FIRST_PIER || d < next) continue;
    out.push(...pointAt(path, d), SEA_BRIDGE);
    next = d + PIERS;
  }
  return Float32Array.from(out);
}

/** Metres over which the tracks part for a platform. */
const SPREAD = 70;

/** How the rails lie: `RAIL_STRIDE` numbers for every spot, as in `TransitLine.rails`. */
export function trainRails(long: number, climbs: number, stops: readonly number[]): Float32Array {
  const level = PLATFORM.train.half + 5;
  const spots = new Set<number>([0, long, climbs]);
  for (let d = 12; d < long; d += 12) spots.add(d);
  for (const at of stops) for (const s of SIDES) spots.add(clamp(at + s * level, 0, long));
  const out: number[] = [];
  for (const d of [...spots].sort((a, b) => a - b)) {
    if (d - (out[out.length - RAIL_STRIDE] ?? -1) < 0.05) continue;
    const off = Math.max(0, Math.min(...stops.map((at) => Math.abs(at - d))) - level);
    const t = clamp(off / SPREAD, 0, 1);
    const part = 1 - t * t * (3 - 2 * t);
    out.push(d, climbAt(d - climbs), APART.train + (TRACK - APART.train) * part);
  }
  return Float32Array.from(out);
}
