/**
 * The skin of a toy. Limbs of one colour flow over into each other, as cloth does that is sewn from one
 * piece; limbs of another colour are pieces of their own, so the line between two colours is sharp.
 */
import type { Point } from "@games/stage";
import type { Block, Limb } from "../engine";

export interface Skin {
  /** Six numbers a point: its place and its normal. */
  points: number[];
  triangles: number[];
}

/** How wide the place is where two limbs flow over into each other, in centimetres. */
const FLOW = 1.1;
/** The size of a triangle, about. */
const CELL = 0.62;

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * How far a point is from the skin of all of them together. Below 0 it is inside. It is asked a million times
 * before a game starts, so it is written for speed.
 */
export function depthOf(limbs: readonly Limb[]): (x: number, y: number, z: number) => number {
  const n = new Float64Array(limbs.length * 8);
  for (const [i, { a, b = a, r }] of limbs.entries()) {
    const way = minus(b, a);
    const l = dot(way, way);
    n.set([...a, ...way, l > 0 ? 1 / l : 0, r], i * 8);
  }
  return (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < n.length; i += 8) {
      const [dx, dy, dz] = [n[i + 3] as number, n[i + 4] as number, n[i + 5] as number];
      let px = x - (n[i] as number);
      let py = y - (n[i + 1] as number);
      let pz = z - (n[i + 2] as number);
      const along = (px * dx + py * dy + pz * dz) * (n[i + 6] as number);
      const t = Math.max(0, Math.min(1, along));
      px -= dx * t;
      py -= dy * t;
      pz -= dz * t;
      const e = Math.sqrt(px * px + py * py + pz * pz) - (n[i + 7] as number);
      const gap = FLOW - Math.abs(d - e);
      d = Math.min(d, e) - (gap > 0 ? (gap * gap) / (4 * FLOW) : 0);
    }
    return d;
  };
}

/** One limb: a ball, or a rod with round ends. */
export function rod({ a, b = a, r }: Limb): Skin {
  const way = minus(b, a);
  const long = Math.sqrt(dot(way, way));
  const up: Point = long > 1e-6 ? [way[0] / long, way[1] / long, way[2] / long] : [0, 1, 0];
  const other: Point = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const cross = (u: Point, v: Point): Point => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const side = cross(other, up);
  const l = Math.sqrt(dot(side, side));
  const right: Point = [side[0] / l, side[1] / l, side[2] / l];
  const front = cross(up, right);
  const around = r > 2 ? 32 : r > 0.8 ? 20 : 12;
  const half = around / 4;
  const points: number[] = [];
  const triangles: number[] = [];
  // Rings from the top of `b` down to the bottom of `a`. The middle one is there twice: once at each end.
  const rings: [end: Point, angle: number][] = [];
  for (let k = 0; k <= half; k++) rings.push([b, (k / half) * (Math.PI / 2)]);
  for (let k = 0; k <= half; k++) rings.push([a, ((k / half + 1) * Math.PI) / 2]);
  for (const [end, angle] of rings) {
    const [flat, high] = [Math.sin(angle), Math.cos(angle)];
    for (let k = 0; k < around; k++) {
      const turn = (k / around) * Math.PI * 2;
      const [c, s] = [Math.cos(turn) * flat, Math.sin(turn) * flat];
      const n = [0, 1, 2].map(
        (i) =>
          (right[i as 0] as number) * c +
          (front[i as 0] as number) * s +
          (up[i as 0] as number) * high,
      );
      points.push(...n.map((v, i) => (end[i as 0] as number) + v * r), ...n);
    }
  }
  for (let ring = 0; ring + 1 < rings.length; ring++) {
    for (let k = 0; k < around; k++) {
      const [p, q] = [ring * around + k, ring * around + ((k + 1) % around)];
      triangles.push(p, p + around, q, q, p + around, q + around);
    }
  }
  return { points, triangles };
}

/** Lines over one side of a block: at which end they are, and how far round the edge, in parts of an eighth turn. */
const LINES = [
  [-1, -1],
  [-1, -0.5],
  [-1, 0],
  [1, 0],
  [1, 0.5],
  [1, 1],
] as const;

/** A block with round edges. */
export function slab({ at, size, r, lean = 0 }: Block): Skin {
  const core = size.map((s) => Math.max(0, s / 2 - r)) as [number, number, number];
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const leans = ([x, y, z]: Point): Point => [x * cos - y * sin, x * sin + y * cos, z];
  const points: number[] = [];
  const triangles: number[] = [];
  for (const side of [0, 1, 2] as const) {
    for (const way of [-1, 1]) {
      const first = points.length / 6;
      // In this order the three make a right hand, so every triangle looks outside.
      const [u, v] = [((side + 1) % 3) as 0 | 1 | 2, ((side + 2) % 3) as 0 | 1 | 2];
      for (const [endU, partU] of LINES) {
        for (const [endV, partV] of LINES) {
          const n: [number, number, number] = [0, 0, 0];
          n[side] = way;
          n[u] = Math.tan((partU * Math.PI) / 4);
          n[v] = Math.tan((partV * Math.PI) / 4);
          const l = Math.hypot(...n);
          const p: [number, number, number] = [0, 0, 0];
          p[side] = way * core[side];
          p[u] = endU * core[u];
          p[v] = endV * core[v];
          const normal = leans([n[0] / l, n[1] / l, n[2] / l]);
          const place = leans(p);
          points.push(...place.map((c, k) => c + (at[k as 0] ?? 0) + (normal[k as 0] ?? 0) * r));
          points.push(...normal);
        }
      }
      const many = LINES.length;
      for (let i = 0; i + 1 < many; i++) {
        for (let j = 0; j + 1 < many; j++) {
          const a = first + i * many + j;
          const [b, c, d] = [a + many, a + many + 1, a + 1];
          if (way > 0) triangles.push(a, b, c, a, c, d);
          else triangles.push(a, c, b, a, d, c);
        }
      }
    }
  }
  return { points, triangles };
}

/** A toy in other colours has the same skin. */
const made = new Map<string, Skin>();

/** Limbs that flow over into each other, or the one limb that it is. */
export function flowing(limbs: readonly Limb[]): Skin {
  if (limbs.length === 1) return rod(limbs[0] as Limb);
  const name = JSON.stringify(limbs);
  const known = made.get(name) ?? net(limbs);
  made.set(name, known);
  return known;
}

/**
 * A net is laid over the space around the limbs: every cell with skin in it gets one point, that then slides
 * onto the skin, and the points of cells next to each other are joined.
 */
function net(limbs: readonly Limb[]): Skin {
  const depth = depthOf(limbs);
  const low = [0, 1, 2].map((k) =>
    Math.min(...limbs.map(({ a, b = a, r }) => Math.min(a[k as 0], b[k as 0]) - r)),
  );
  const high = [0, 1, 2].map((k) =>
    Math.max(...limbs.map(({ a, b = a, r }) => Math.max(a[k as 0], b[k as 0]) + r)),
  );
  // One empty cell around it.
  const from = low.map((v) => v - CELL * 1.5) as [number, number, number];
  const n = high.map((v, k) => Math.ceil((v - (from[k] as number)) / CELL) + 2);
  const [nx, ny, nz] = n as [number, number, number];
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const deep = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++)
        deep[at(x, y, z)] = depth(from[0] + x * CELL, from[1] + y * CELL, from[2] + z * CELL);
  const points: number[] = [];
  const triangles: number[] = [];
  const point = new Int32Array(nx * ny * nz).fill(-1);
  const normal = (x: number, y: number, z: number): Point => {
    const e = 0.02;
    const gx = depth(x + e, y, z) - depth(x - e, y, z);
    const gy = depth(x, y + e, z) - depth(x, y - e, z);
    const gz = depth(x, y, z + e) - depth(x, y, z - e);
    const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    return [gx / l, gy / l, gz / l];
  };
  const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2] as const);
  for (let z = 0; z + 1 < nz; z++)
    for (let y = 0; y + 1 < ny; y++)
      for (let x = 0; x + 1 < nx; x++) {
        let inside = 0;
        for (const [i, j, k] of CORNERS)
          if ((deep[at(x + i, y + j, z + k)] as number) < 0) inside++;
        if (inside === 0 || inside === 8) continue;
        // From the middle of the cell onto the skin.
        let p: Point = [
          from[0] + (x + 0.5) * CELL,
          from[1] + (y + 0.5) * CELL,
          from[2] + (z + 0.5) * CELL,
        ];
        for (let k = 0; k < 3; k++) {
          const [d, g] = [depth(...p), normal(...p)];
          p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d];
        }
        point[at(x, y, z)] = points.length / 6;
        points.push(...p, ...normal(...p));
      }
  // Every line of the net that goes through the skin has four cells around it: those four points are a face.
  const step = [1, nx, nx * ny] as const;
  for (let z = 1; z + 1 < nz; z++)
    for (let y = 1; y + 1 < ny; y++)
      for (let x = 1; x + 1 < nx; x++) {
        const here = at(x, y, z);
        for (const axis of [0, 1, 2] as const) {
          const a = (deep[here] as number) < 0;
          const b = (deep[here + step[axis]] as number) < 0;
          if (a === b) continue;
          const [u, v] = [step[((axis + 1) % 3) as 0], step[((axis + 2) % 3) as 0]];
          const [p, q, r, s] = [here - u - v, here - v, here, here - u].map(
            (i) => point[i] as number,
          ) as [number, number, number, number];
          if (a) triangles.push(p, q, r, p, r, s);
          else triangles.push(p, r, q, p, s, r);
        }
      }
  return { points, triangles };
}
