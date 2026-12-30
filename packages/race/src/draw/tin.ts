/** Tin toys as triangles: pressed shells, balls, rods and boxes in flat colours. Centimetres, they look along +z. Pure. */
import { boxShape, type Colour, light, type Triangles } from "@games/stage";

type Three = readonly [number, number, number];
const { PI, cos, hypot, sin } = Math;

/** `tin`: painted and shiny. `metal`: bare. `dyed`: every one that is drawn has a colour of its own. */
export type Kind = "tin" | "metal" | "dyed" | "flat" | "wet";
const KINDS: Record<Kind, number> = { dyed: -1, flat: 0, tin: 1, metal: 2, wet: 3 };
/** Numbers of one point: place, normal, colour, and what it is made of. */
export const TIN_POINT = [3, 3, 3, 1] as const;
const EACH = 10;

export function createTin() {
  const vertices: number[] = [];
  const indices: number[] = [];

  /** A sheet of points, so many in a row. Its triangles look the way of their normals. */
  const sheet = (
    colour: Colour,
    kind: Kind,
    wide: number,
    points: readonly { at: Three; normal: Three }[],
  ) => {
    const paint = light(colour);
    const first = vertices.length / EACH;
    for (const { at, normal } of points) {
      const l = hypot(...normal) || 1;
      vertices.push(...at, ...normal.map((n) => n / l), ...paint, KINDS[kind]);
    }
    const p = (n: number) => points[n] as { at: Three; normal: Three };
    for (let row = 0; row + 1 < points.length / wide; row++) {
      for (let k = 0; k + 1 < wide; k++) {
        const [a, b, c, d] = [0, 1, wide, wide + 1].map((n) => row * wide + k + n) as [
          number,
          number,
          number,
          number,
        ];
        for (const [x, y, z] of [
          [a, b, c],
          [b, d, c],
        ] as [number, number, number][]) {
          const [o, q, r] = [p(x).at, p(y).at, p(z).at];
          const e = [q[0] - o[0], q[1] - o[1], q[2] - o[2]] as const;
          const f = [r[0] - o[0], r[1] - o[1], r[2] - o[2]] as const;
          const way = [
            e[1] * f[2] - e[2] * f[1],
            e[2] * f[0] - e[0] * f[2],
            e[0] * f[1] - e[1] * f[0],
          ] as const;
          if (hypot(...way) < 1e-9) continue;
          const [m, n, l] = [p(x).normal, p(y).normal, p(z).normal];
          const out = way.reduce(
            (sum, w, i) => sum + w * ((m[i] as number) + (n[i] as number) + (l[i] as number)),
            0,
          );
          indices.push(first + x, ...(out > 0 ? [first + y, first + z] : [first + z, first + y]));
        }
      }
    }
  };

  const api = {
    /**
     * A pressed shell: seen from the side it is a line from below to above, `[how far from the middle, how high]`.
     * `flat` presses it together from front to back, as tin toys are. `bands` paints it in strips of the line.
     */
    shell(
      line: readonly (readonly [number, number])[],
      colours: Colour | readonly Colour[],
      {
        at = [0, 0] as readonly [x: number, z: number],
        flat = 0.78,
        lean = 0,
        kind = "tin" as Kind,
        sides = 22,
      } = {},
    ) {
      const bands = typeof colours === "string" ? [colours] : colours;
      const row = (k: number, n: readonly [number, number]) => {
        const [r, y] = line[k] as readonly [number, number];
        return Array.from({ length: sides + 1 }, (_, i) => {
          const a = (i / sides) * PI * 2;
          const [c, s] = [cos(a), sin(a)];
          return {
            at: [at[0] + r * s, y, at[1] + r * c * flat + y * lean] as Three,
            normal: [n[0] * s * flat, n[1], n[0] * c] as Three,
          };
        });
      };
      const ways = line.slice(1).map(([r, y], k) => {
        const [r0, y0] = line[k] as readonly [number, number];
        const l = hypot(r - r0, y - y0) || 1;
        return [(y - y0) / l, -(r - r0) / l] as const;
      });
      for (let k = 0; k + 1 < line.length; k++) {
        const own = ways[k] as readonly [number, number];
        // Round to the eye where the line bends a little, and a real edge where it bends a lot.
        const with_ = (other?: readonly [number, number]) =>
          other && other[0] * own[0] + other[1] * own[1] > 0.55
            ? ([own[0] + other[0], own[1] + other[1]] as const)
            : own;
        sheet(bands[k % bands.length] as Colour, kind, sides + 1, [
          ...row(k, with_(ways[k - 1])),
          ...row(k + 1, with_(ways[k + 1])),
        ]);
      }
      return api;
    },

    /** A ball, or an egg with three sizes. */
    ball(
      [x, y, z]: Three,
      size: number | Three,
      colour: Colour,
      { kind = "tin" as Kind, fine = 12 } = {},
    ) {
      const [rx, ry, rz] = typeof size === "number" ? [size, size, size] : size;
      const points = Array.from({ length: fine + 1 }, (_, i) => {
        const up = (i / fine) * PI;
        return Array.from({ length: fine * 2 + 1 }, (_, k) => {
          const a = (k / fine) * PI;
          const n: Three = [sin(up) * cos(a), cos(up), sin(up) * sin(a)];
          return {
            at: [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz] as Three,
            normal: [n[0] / rx, n[1] / ry, n[2] / rz] as Three,
          };
        });
      }).flat();
      sheet(colour, kind, fine * 2 + 1, points);
      return api;
    },

    /** A rod along points, as thick as this. It is closed at both ends by being thin there. */
    rod(points: readonly Three[], thick: number, colour: Colour, { kind = "metal" as Kind } = {}) {
      const sides = 8;
      const all = [points[0] as Three, ...points, points[points.length - 1] as Three];
      const rows = all.map((at, k) => {
        const [a, b] = [
          all[Math.max(0, k - 1)] as Three,
          all[Math.min(all.length - 1, k + 1)] as Three,
        ];
        const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
        const l = hypot(...way) || 1;
        const [dx, dy, dz] = [way[0] / l, way[1] / l, way[2] / l];
        const side = hypot(dx, dz) > 0.1 ? [-dz, 0, dx] : [1, 0, 0];
        const sl = hypot(...side);
        const [ax, ay, az] = [
          (side[0] as number) / sl,
          (side[1] as number) / sl,
          (side[2] as number) / sl,
        ];
        const [bx, by, bz] = [dy * az - dz * ay, dz * ax - dx * az, dx * ay - dy * ax];
        const r = k === 0 || k === all.length - 1 ? 0.001 : thick;
        return Array.from({ length: sides + 1 }, (_, i) => {
          const t = (i / sides) * PI * 2;
          const [c, s] = [cos(t), sin(t)];
          const n: Three = [ax * c + bx * s, ay * c + by * s, az * c + bz * s];
          return { at: [at[0] + n[0] * r, at[1] + n[1] * r, at[2] + n[2] * r] as Three, normal: n };
        });
      });
      sheet(colour, kind, sides + 1, rows.flat());
      return api;
    },

    box(from: Three, to: Three, colour: Colour, { round = 0.12, kind = "tin" as Kind } = {}) {
      const paint = light(colour);
      const triangles = boxShape(from, to, round, vertices.length / EACH, (at, normal) =>
        vertices.push(...at, ...normal, ...paint, KINDS[kind]),
      );
      for (const i of triangles) indices.push(i);
      return api;
    },

    done: (): Triangles => ({
      vertices: new Float32Array(vertices),
      indices: new Uint16Array(indices),
    }),
  };
  return api;
}
export type Tin = ReturnType<typeof createTin>;
