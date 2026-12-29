/**
 * What is round on a table: a half circle of cloth, the rail that goes round it, and brass cups to put a
 * glass in. As shapes for the stage. Pure.
 */
import type { Form, Material } from "@games/stage";

const { PI, cos, hypot, sin } = Math;

/** One point of a line over the table, and which way is out there. */
export interface Bend {
  x: number;
  z: number;
  /** One long together. */
  outX: number;
  outZ: number;
}
/** How a rail looks when you saw it through: so far out from the line, and so high. */
export type Profile = readonly (readonly [out: number, high: number])[];

/** The dealer sits at the straight side, `back`. From `middle` on it is half a circle. */
export interface HalfRound {
  half: number;
  back: number;
  middle: number;
}

/** The edge of the cloth, from the left of the dealer's side round to the right. */
export function edgeOf({ half, back, middle }: HalfRound, steps = 84): Bend[] {
  const round = Array.from({ length: steps + 1 }, (_, k): Bend => {
    const a = PI * (1 - k / steps);
    const [outX, outZ] = [cos(a), sin(a)];
    return { x: half * outX, z: middle + half * outZ, outX, outZ };
  });
  return [
    { x: -half, z: back, outX: -1, outZ: 0 },
    ...round,
    { x: half, z: back, outX: 1, outZ: 0 },
  ];
}

/** A whole round about one point: for a cup. */
export const about = (x: number, z: number, steps = 28): Bend[] =>
  Array.from({ length: steps + 1 }, (_, k) => {
    const a = -(k / steps) * PI * 2;
    return { x, z, outX: cos(a), outZ: sin(a) };
  });

/** Rows of points as long as the line, with triangles between each row and the next one. */
const between = (first: number, long: number): number[] =>
  Array.from({ length: long - 1 }, (_, i) => {
    const [a, b] = [first + i, first + i + long];
    return [a, b, a + 1, a + 1, b, b + 1];
  }).flat();

/**
 * A rail along a line. The profile goes from the inside over the top to the outside. `smooth`: its corners are
 * round to the eye.
 */
export function sweep(
  line: readonly Bend[],
  profile: Profile,
  material: Material,
  smooth = false,
): Form {
  const points: number[] = [];
  const triangles: number[] = [];
  const row = ([out, high]: Profile[number], [o, up]: readonly [number, number]) => {
    const l = hypot(o, up) || 1;
    for (const { x, z, outX, outZ } of line) {
      points.push(x + outX * out, high, z + outZ * out);
      points.push((outX * o) / l, up / l, (outZ * o) / l);
    }
  };
  /** Which way each piece of the profile looks. */
  const ways = profile.slice(1).map(([out, high], k) => {
    const [o, h] = profile[k] as Profile[number];
    const l = hypot(out - o, high - h) || 1;
    return [(h - high) / l, (out - o) / l] as const;
  });
  const way = (k: number) => ways[Math.min(ways.length - 1, Math.max(0, k))] as [number, number];
  const long = line.length;
  if (smooth) {
    for (const [k, at] of profile.entries()) {
      const [a, b] = [way(k - 1), way(k)];
      row(at, [a[0] + b[0], a[1] + b[1]]);
      if (k > 0) triangles.push(...between((k - 1) * long, long));
    }
    return { points, triangles, material };
  }
  for (const [k, own] of ways.entries()) {
    row(profile[k] as Profile[number], own);
    row(profile[k + 1] as Profile[number], own);
    triangles.push(...between(k * 2 * long, long));
  }
  return { points, triangles, material };
}

/** The cloth, from the straight side to the edge. */
export function cloth(line: readonly Bend[], back: number, material: Material): Form {
  const points = [
    ...line.flatMap(({ x }) => [x, 0, back, 0, 1, 0]),
    ...line.flatMap(({ x, z }) => [x, 0, z, 0, 1, 0]),
  ];
  return { points, triangles: between(0, line.length), material };
}
