/**
 * The passages of a metro station. A passage always leaves a hall straight out of its wall, has only
 * square corners, and ends in a small room where the stairs begin. So however the street above lies, you
 * never come in at a sharp angle, and no wall ever stands in a hall.
 */
import { type Build, SIDES } from "./stations";
import type { Span, StationWay } from "./types";

/** Half the width of a passage, and half the size of the room at the stairs. */
const [HALF, LANDING] = [1.7, 2.4];
/** From the foot of the stairs to the middle of that room. */
export const TO_ROOM = 2.9;
/** The shortest piece of passage that still looks like one. */
const PIECE = 4.2;
/** From a wall to the middle of a room at the stairs, at least. */
export const LEAST = PIECE + LANDING + 0.05;
/** Rock between a passage and a hall beside it, and the height somebody needs. */
const [ROCK, HEAD] = [0.9, 3.1];
/** The longest way from a hall to the stairs, in metres. */
const FAR = 120;

type Spot = readonly [a: number, b: number];
export interface Box {
  a: Span;
  b: Span;
}
/** A piece of the wall of a hall where a door can be, and which way it looks. */
export interface Wall extends Box {
  na: -1 | 0 | 1;
  nb: -1 | 0 | 1;
}
/** Stairs between two floors, as seen from the passage: where they begin there, and where they go. */
export interface Stairs {
  /** The end at the passage. */
  at: Spot;
  /** Which way they go from there, up or down, and how long and how high they are. */
  ua: number;
  ub: number;
  long: number;
  up: number;
}

const inBox = (o: Box, [a, b]: Spot, more: number): boolean =>
  a > o.a[0] - more && a < o.a[1] + more && b > o.b[0] - more && b < o.b[1] + more;

const overlap = (p: Box, q: Box, more: number): boolean =>
  p.a[0] < q.a[1] + more &&
  p.a[1] > q.a[0] - more &&
  p.b[0] < q.b[1] + more &&
  p.b[1] > q.b[0] - more;

/** The floor of a straight piece, with a square corner at the end of it. */
function boxOf([a0, b0]: Spot, [a1, b1]: Spot): Box {
  return {
    a: [Math.min(a0, a1) - HALF, Math.max(a0, a1) + HALF],
    b: [Math.min(b0, b1) - HALF, Math.max(b0, b1) + HALF],
  };
}

/** The walls of a hall where doors can come: at both ends, and in the sides within these metres. */
export function wallsOf({ a, b }: Box, sides: Span[], ends: readonly (-1 | 1)[] = SIDES): Wall[] {
  const middle: Span = [b[0] + LANDING, b[1] - LANDING];
  return [
    ...ends.map((s): Wall => {
      const at = s > 0 ? a[1] : a[0];
      return { a: [at, at], b: middle, na: s, nb: 0 };
    }),
    ...sides.flatMap((range) =>
      SIDES.map((s): Wall => {
        const at = s > 0 ? b[1] : b[0];
        return { a: range, b: [at, at], na: 0, nb: s };
      }),
    ),
  ];
}

export interface Passage {
  /** From the room at the stairs to the door. */
  spots: Spot[];
  wall: Wall;
  cost: number;
}

/** Every way with square corners from a spot to a wall. */
function waysTo(s: Spot, wall: Wall): Spot[][] {
  // The same for a side and for an end: `m` runs out of the wall, `o` along it.
  const side = wall.na === 0;
  const [m, o] = side ? [s[1], s[0]] : [s[0], s[1]];
  const [at, range] = side ? [wall.b[0], wall.a] : [wall.a[0], wall.b];
  const n = side ? wall.nb : wall.na;
  const spot = (sm: number, so: number): Spot => (side ? [so, sm] : [sm, so]);
  const ahead = (m - at) * n;
  if (ahead < PIECE + LANDING) return [];
  const out: Spot[][] = [];
  const straight = Math.min(range[1], Math.max(range[0], o));
  for (const door of new Set([straight, range[0], (range[0] + range[1]) / 2, range[1]])) {
    const jog = Math.abs(door - o);
    if (jog < 0.05) {
      out.push([s, spot(at, o)]);
      continue;
    }
    if (jog < PIECE) continue;
    // Along the wall first and then straight at the door, or the other way round.
    out.push([s, spot(m, door), spot(at, door)]);
    const stub = PIECE + HALF;
    if (ahead > stub + PIECE) {
      out.push([s, spot(at + n * stub, o), spot(at + n * stub, door), spot(at, door)]);
    }
  }
  return out;
}

/**
 * The best passage from these stairs to one of the walls, or null. `boxes` are the halls and platforms
 * it has to stay out of, `built` what is there already.
 */
export function findPassage(
  stairs: Stairs,
  walls: Wall[],
  boxes: Box[],
  built: StationWay[],
  z: number,
): Passage | null {
  const { at, ua, ub, long, up } = stairs;
  const room: Spot = [at[0] - ua * TO_ROOM, at[1] - ub * TO_ROOM];
  const landing: Box = {
    a: [room[0] - LANDING, room[0] + LANDING],
    b: [room[1] - LANDING, room[1] + LANDING],
  };
  if (boxes.some((o) => overlap(landing, o, ROCK))) return null;
  // The part of the stairs that is as low, or as high, as somebody in the passage.
  const steps: Spot[] = [];
  for (let d = 0; d <= long; d += 0.7) {
    if (Math.abs((up * d) / long) < HEAD) steps.push([at[0] + ua * d, at[1] + ub * d]);
  }
  if (steps.some((p) => boxes.some((o) => inBox(o, p, 1.5)))) return null;
  /** Everything that is there already, at this height. */
  const taken: { spot: Spot; stairs: boolean }[] = [];
  for (const w of built) {
    const [p, q] = [w.from, w.to];
    const far = Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]));
    for (let d = 0; d <= far; d += 0.7) {
      const t = far > 0 ? d / far : 0;
      if (Math.abs(p[2] + (q[2] - p[2]) * t - z) > HEAD) continue;
      const spot: Spot = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      taken.push({ spot, stairs: w.kind === "stairs" || w.kind === "shaft" });
    }
  }
  if (taken.some((o) => steps.some((p) => near(p, o.spot, 2.6)))) return null;
  if (taken.some((o) => o.stairs && inBox(landing, o.spot, 1.3))) return null;

  let best: Passage | null = null;
  for (const wall of walls) {
    for (const spots of waysTo(room, wall)) {
      const pieces = spots.slice(1).map((q, i) => ({ p: spots[i] as Spot, q }));
      let cost = (spots.length - 2) * 7;
      for (const { p, q } of pieces) cost += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
      if (cost > FAR || (best && cost >= best.cost)) continue;
      const floors = pieces.map(({ p, q }, i) => {
        // The last piece ends at the wall. The hall behind it is no rock.
        const last = i === pieces.length - 1;
        const end: Spot = last
          ? [q[0] + wall.na * (HALF + ROCK + 0.1), q[1] + wall.nb * (HALF + ROCK + 0.1)]
          : q;
        return boxOf(p, end);
      });
      if (floors.some((f) => boxes.some((o) => overlap(f, o, ROCK)))) continue;
      // Not below or above its own stairs. The first steps lie in front of the room.
      if (floors.some((f) => steps.some((s, i) => i > 1 && inBox(f, s, 1.2)))) continue;
      let blocked = false;
      for (const { spot, stairs: hard } of taken) {
        if (!floors.some((f) => inBox(f, spot, hard ? 1.3 : 0.6))) continue;
        // Two passages may cross or join, but one half in the other is ugly.
        if (hard) blocked = true;
        else cost += 2.5;
      }
      if (blocked || (best && cost >= best.cost)) continue;
      best = { spots, wall, cost };
    }
  }
  return best;
}

const near = ([a, b]: Spot, [c, d]: Spot, room: number): boolean =>
  (a - c) * (a - c) + (b - d) * (b - d) < room * room;

/** Digs a passage: the room at the stairs, every piece, and the door. */
export function digPassage(
  o: Pick<Build, "floors" | "ways">,
  { at, ua, ub }: Stairs,
  { spots, wall }: Passage,
  z: number,
  leads?: number,
) {
  const [a, b] = spots[0] as Spot;
  o.ways.push({
    kind: "passage",
    from: [at[0], at[1], z],
    to: [at[0] - ua * TO_ROOM, at[1] - ub * TO_ROOM, z],
    wide: 2.2,
  });
  o.floors.push({
    kind: "landing",
    a: [a - LANDING, a + LANDING],
    b: [b - LANDING, b + LANDING],
    z,
  });
  spots.slice(1).forEach((q, i) => {
    const p = spots[i] as Spot;
    const last = i === spots.length - 2;
    const [da, db] = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])];
    // Into the hall a bit, or round the corner.
    const more = last ? 0.3 : HALF;
    o.ways.push({
      kind: "passage",
      from: [p[0], p[1], z],
      to: last
        ? [q[0] - wall.na * more, q[1] - wall.nb * more, z]
        : [q[0] + da * more, q[1] + db * more, z],
      wide: HALF * 2,
      ...(last && leads !== undefined ? { leads } : {}),
    });
  });
}
