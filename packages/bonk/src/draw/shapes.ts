/** A few simple shapes, as points with a normal and triangles. Everything that is no box is turned around a line. */
import { boxShape, type Point } from "@games/stage";
import { type Turned, turn } from "./turns";

export interface Shape {
  /** Six numbers a point: its place and its normal. */
  points: number[];
  triangles: number[];
}

const unit = ([x, y, z]: Point): Point => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Turns every triangle so that it looks the way its points do. So nobody has to think about their order. */
function outside({ points, triangles }: Shape): Shape {
  const at = (i: number, k: number): Point => {
    const p = i * 6 + k;
    return [points[p] as number, points[p + 1] as number, points[p + 2] as number];
  };
  const out: number[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = triangles.slice(i, i + 3) as [number, number, number];
    const [p, q, r] = [at(a, 0), at(b, 0), at(c, 0)];
    const flat = cross(
      [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
    );
    if (Math.hypot(...flat) < 1e-9) continue;
    const n = [a, b, c].map((v) => at(v, 3));
    const same = n.reduce((sum, v) => sum + v[0] * flat[0] + v[1] * flat[1] + v[2] * flat[2], 0);
    if (same >= 0) out.push(a, b, c);
    else out.push(a, c, b);
  }
  return { points, triangles: out };
}

/** A line of [how far from the middle, how high], turned around an upright line. Smooth within one line. */
export function lathe(line: readonly (readonly [r: number, y: number])[], around = 28): Shape {
  const points: number[] = [];
  const triangles: number[] = [];
  const n = line.length;
  for (const [i, [r, y]] of line.entries()) {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n - 1, i + 1)]] as [
      [number, number],
      [number, number],
    ];
    // At a right angle to the line, to the outside when it goes up.
    const [nr, ny] = [b[1] - a[1], a[0] - b[0]];
    const l = Math.hypot(nr, ny) || 1;
    for (let k = 0; k <= around; k++) {
      const t = (k / around) * Math.PI * 2;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      points.push(c * r, y, s * r, (c * nr) / l, ny / l, (s * nr) / l);
    }
  }
  const row = around + 1;
  for (let i = 0; i + 1 < n; i++)
    for (let k = 0; k < around; k++) {
      const p = i * row + k;
      triangles.push(p, p + row, p + 1, p + 1, p + row, p + row + 1);
    }
  return outside({ points, triangles });
}

/** A ball, or an egg when it has three sizes. */
export function ball(at: Point, size: number | Point, around = 22): Shape {
  const [rx, ry, rz] = typeof size === "number" ? [size, size, size] : size;
  const high = Math.ceil(around / 2);
  const line = Array.from({ length: high + 1 }, (_, i) => {
    const a = (i / high - 0.5) * Math.PI;
    return [Math.cos(a), Math.sin(a)] as const;
  });
  const { points, triangles } = lathe(line, around);
  for (let i = 0; i < points.length; i += 6) {
    const [x, y, z] = points.slice(i, i + 3) as [number, number, number];
    // Of a ball around the middle the normal is the place itself.
    const n = unit([x / rx, y / ry, z / rz]);
    points.splice(i, 6, at[0] + x * rx, at[1] + y * ry, at[2] + z * rz, ...n);
  }
  return { points, triangles };
}

/** A rod from one point to another. Its ends are round, unless they are `flat`. */
export function rod(a: Point, b: Point, r: number, { flat = false, around = 14 } = {}): Shape {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const up = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const right = unit(cross(Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], up));
  const front = cross(right, up);
  const bends = 5;
  const end = (k: number) => {
    const t = ((k / bends) * Math.PI) / 2;
    return [r * Math.sin(t), r * Math.cos(t)] as const;
  };
  const pieces = flat
    ? [
        lathe(
          [
            [0, 0],
            [r, 0],
          ],
          around,
        ),
        lathe(
          [
            [r, 0],
            [r, long],
          ],
          around,
        ),
        lathe(
          [
            [r, long],
            [0, long],
          ],
          around,
        ),
      ]
    : [
        lathe(
          [
            ...Array.from({ length: bends + 1 }, (_, k) => {
              const [x, y] = end(k);
              return [x, -y] as const;
            }),
            ...Array.from({ length: bends + 1 }, (_, k) => {
              const [x, y] = end(bends - k);
              return [x, long + y] as const;
            }),
          ],
          around,
        ),
      ];
  return joined(
    pieces.map((shape) => {
      const go = ([x, y, z]: Point): Point =>
        [0, 1, 2].map((k) => {
          const i = k as 0 | 1 | 2;
          return right[i] * x + up[i] * y + front[i] * z;
        }) as unknown as Point;
      const points: number[] = [];
      for (let i = 0; i < shape.points.length; i += 6) {
        const p = go(shape.points.slice(i, i + 3) as unknown as Point);
        const n = go(shape.points.slice(i + 3, i + 6) as unknown as Point);
        points.push(p[0] + a[0], p[1] + a[1], p[2] + a[2], ...n);
      }
      return outside({ points, triangles: shape.triangles });
    }),
  );
}

/** A flat star with five points that looks to the front and to the back. */
export function star(r: number, thick: number, inner = 0.5): Shape {
  const points: number[] = [];
  const triangles: number[] = [];
  const corner = (k: number): [number, number] => {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    const far = k % 2 === 0 ? r : r * inner;
    return [Math.cos(a) * far, Math.sin(a) * far];
  };
  for (const side of [1, -1]) {
    // The middle is thicker, so its ten sides each catch their own light.
    for (let k = 0; k < 10; k++) {
      const [p, q] = [corner(k), corner(k + 1)];
      const first = points.length / 6;
      const n = unit(
        cross([p[0], p[1], -side * thick], [q[0], q[1], -side * thick]).map(
          (v) => v * side,
        ) as unknown as Point,
      );
      const way: Point = n[2] * side > 0 ? n : [-n[0], -n[1], -n[2]];
      points.push(0, 0, side * thick, ...way, p[0], p[1], 0, ...way, q[0], q[1], 0, ...way);
      triangles.push(first, first + 1, first + 2);
    }
  }
  return outside({ points, triangles });
}

export function moved({ points, triangles }: Shape, [x, y, z]: Point): Shape {
  return {
    points: points.map((v, i) =>
      i % 6 === 0 ? v + x : i % 6 === 1 ? v + y : i % 6 === 2 ? v + z : v,
    ),
    triangles,
  };
}

/** Turned around 0, 0, 0. */
export function tilted({ points, triangles }: Shape, way: Turned): Shape {
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 3)
    out.push(...turn(way, points.slice(i, i + 3) as unknown as Point));
  return { points: out, triangles };
}

/** A block with round edges, between two corners. */
export function block(from: Point, to: Point, round = 0.4): Shape {
  const points: number[] = [];
  const triangles = boxShape(from, to, round, 0, (at, normal) => points.push(...at, ...normal));
  return outside({ points, triangles });
}

/** Its sides go up, as the brim of a hat: so much for a centimetre further from the middle, squared. */
export function curled({ points, triangles }: Shape, much: number): Shape {
  const out = [...points];
  for (let i = 0; i < out.length; i += 6) {
    const [x, nx, ny] = [out[i], out[i + 3], out[i + 4]] as [number, number, number];
    out[i + 1] = (out[i + 1] as number) + much * x * x;
    // It slopes there, so it catches the light in another way.
    const n = unit([nx - 2 * much * x * ny, ny, out[i + 5] as number]);
    [out[i + 3], out[i + 4], out[i + 5]] = n;
  }
  return { points: out, triangles };
}

/** Stretched over the width, the height and the depth. */
export function sized({ points, triangles }: Shape, [x, y, z]: Point): Shape {
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 6) {
    const [px, py, pz, nx, ny, nz] = points.slice(i, i + 6) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    out.push(px * x, py * y, pz * z, ...unit([nx / x, ny / y, nz / z]));
  }
  return { points: out, triangles };
}

export function joined(shapes: readonly Shape[]): Shape {
  const points: number[] = [];
  const triangles: number[] = [];
  for (const shape of shapes) {
    const first = points.length / 6;
    for (const v of shape.points) points.push(v);
    for (const t of shape.triangles) triangles.push(first + t);
  }
  return { points, triangles };
}

/** A plate that lies flat with a round hole in the middle. `wide` and `deep`: from the middle to its edges. */
export function holed(wide: number, deep: number, r: number, around = 40): Shape {
  const points: number[] = [];
  const triangles: number[] = [];
  // All around, and exactly in the four corners too.
  const corner = Math.atan2(deep, wide);
  const turns = [
    ...Array.from({ length: around }, (_, k) => (k / around) * Math.PI * 2),
    ...[corner, Math.PI - corner, Math.PI + corner, Math.PI * 2 - corner],
  ].sort((a, b) => a - b);
  turns.push(Math.PI * 2);
  for (const [k, t] of turns.entries()) {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const far = 1 / Math.max(Math.abs(c) / wide, Math.abs(s) / deep);
    points.push(c * r, 0, s * r, 0, 1, 0, c * far, 0, s * far, 0, 1, 0);
    if (k > 0) triangles.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1);
  }
  return outside({ points, triangles });
}

/** The inside of a pipe that goes down. You look into it. */
export function well(r: number, deep: number, around = 40): Shape {
  const { points, triangles } = lathe(
    [
      [r, -deep],
      [r, 0],
    ],
    around,
  );
  for (let i = 0; i < points.length; i += 6) {
    points[i + 3] = -(points[i + 3] as number);
    points[i + 5] = -(points[i + 5] as number);
  }
  const wall = outside({ points, triangles });
  return joined([
    wall,
    moved(
      lathe(
        [
          [r, 0],
          [0, 0],
        ],
        around,
      ),
      [0, -deep, 0],
    ),
  ]);
}

/** A round edge that lies around a hole. */
export function ring(r: number, thick: number, around = 40): Shape {
  const bends = 10;
  return lathe(
    Array.from({ length: bends + 1 }, (_, k) => {
      const a = (k / bends) * Math.PI;
      return [r + Math.cos(a) * thick, Math.sin(a) * thick] as const;
    }),
    around,
  );
}
