/**
 * Things that are turned round an axis, as triangles: a bowl, a wheel, a drum, a ball. The axis stands up;
 * whoever draws it can lay it down. Centimetres. Pure.
 */
import { type Colour, light } from "@games/stage";

type Three = readonly [number, number, number];
const { PI, cos, hypot, sin } = Math;

/** What a part is made of. `picture`: the picture that goes around it, see `band`. */
export interface Skin {
  /** `dyed`: every one that is drawn has a colour of its own, over this one. */
  kind: "plain" | "dyed" | "wood" | "metal" | "picture";
  colour: Colour;
  /** The dark of the grain or of the shine. Default: a darker `colour`. */
  dark?: Colour;
}
const KINDS = { dyed: -1, plain: 0, wood: 1, metal: 2, picture: 3 } as const;
/** Numbers of one point: place, normal, what it is made of with its place on the picture, and two colours. */
export const SHAPE_POINT = [3, 3, 3, 3, 3] as const;
const EACH = 15;

/** Collects parts, and gives them as one shape. */
export function createShape() {
  const vertices: number[] = [];
  const indices: number[] = [];

  const paint = (skin: Skin) => {
    const colour = light(skin.colour);
    const dark = skin.dark ? light(skin.dark) : colour.map((c) => c * 0.5);
    return { kind: KINDS[skin.kind], tail: [...colour, ...dark] };
  };
  /** A sheet of points, so many wide, with triangles that look the way of their normals. */
  const sheet = (
    skin: Skin,
    wide: number,
    points: readonly { at: Three; normal: Three; u?: number; v?: number }[],
  ) => {
    const { kind, tail } = paint(skin);
    const first = vertices.length / EACH;
    for (const { at, normal, u = 0, v = 0 } of points) {
      const l = hypot(...normal) || 1;
      vertices.push(...at, ...normal.map((n) => n / l), kind, u, v, ...tail);
    }
    const high = points.length / wide;
    for (let row = 0; row + 1 < high; row++) {
      for (let k = 0; k + 1 < wide; k++) {
        const [a, b, c, d] = [0, 1, wide, wide + 1].map((n) => row * wide + k + n);
        for (const three of [
          [a, b, c],
          [b, d, c],
        ] as [number, number, number][]) {
          const [p, q, r] = three.map((n) => (points[n] as { at: Three }).at) as [
            Three,
            Three,
            Three,
          ];
          const [e, f] = [0, 1].map((n) => {
            const to = n === 0 ? q : r;
            return [to[0] - p[0], to[1] - p[1], to[2] - p[2]];
          }) as [number[], number[]];
          const [e0 = 0, e1 = 0, e2 = 0] = e;
          const [f0 = 0, f1 = 0, f2 = 0] = f;
          const way = [e1 * f2 - e2 * f1, e2 * f0 - e0 * f2, e0 * f1 - e1 * f0];
          // Nothing to see: at the tip of a ball two points are the same.
          if (hypot(...way) < 1e-9) continue;
          const out = [0, 1, 2].map((i) =>
            three.reduce((sum, n) => sum + ((points[n] as { normal: Three }).normal[i] ?? 0), 0),
          );
          const right = way.reduce((sum, w, i) => sum + w * (out[i] as number), 0) > 0;
          const [x, y, z] = right ? three : [three[0], three[2], three[1]];
          indices.push(first + x, first + y, first + z);
        }
      }
    }
  };

  const api = {
    /**
     * A ring seen from the side as a line, from `[how far from the middle, how high]` to the next one. It is
     * seen from the side where you stand when you go along the line and look to the left. With `smooth` the
     * corners are round to the eye. `picture`: which part of the picture lies on it, from top to bottom.
     */
    ring(
      line: readonly (readonly [number, number])[],
      skin: Skin,
      {
        parts = 111,
        smooth = false,
        picture = [0, 1] as readonly [number, number],
        // Only this part of the round, as the blocks in the edge of a chip.
        span = [0, PI * 2] as readonly [from: number, to: number],
      } = {},
    ) {
      const ways = line.slice(1).map(([r, y], k) => {
        const [r0, y0] = line[k] as readonly [number, number];
        const l = hypot(r - r0, y - y0) || 1;
        return [-(y - y0) / l, (r - r0) / l] as const;
      });
      const [top, bottom] = picture;
      const row = (
        [r, y]: readonly [number, number],
        [nr, ny]: readonly [number, number],
        v: number,
      ) =>
        Array.from({ length: parts + 1 }, (_, k) => {
          const a = span[0] + (k / parts) * (span[1] - span[0]);
          const [c, s] = [cos(a), sin(a)];
          return {
            at: [r * c, y, r * s] as Three,
            normal: [nr * c, ny, nr * s] as Three,
            ...{ u: k / parts, v },
          };
        });
      if (smooth) {
        const all = line.flatMap((p, k) => {
          const [a, b] = [ways[Math.max(0, k - 1)], ways[Math.min(ways.length - 1, k)]] as [
            readonly [number, number],
            readonly [number, number],
          ];
          const v = top + ((bottom - top) * k) / (line.length - 1);
          return row(p, [a[0] + b[0], a[1] + b[1]], v);
        });
        sheet(skin, parts + 1, all);
        return api;
      }
      for (const [k, way] of ways.entries()) {
        const at = (n: number) => top + ((bottom - top) * n) / ways.length;
        const [p, q] = [line[k], line[k + 1]] as [
          readonly [number, number],
          readonly [number, number],
        ];
        sheet(skin, parts + 1, [...row(p, way, at(k)), ...row(q, way, at(k + 1))]);
      }
      return api;
    },

    /** A ball. */
    ball([x, y, z]: Three, radius: number, skin: Skin, fine = 20) {
      const points = Array.from({ length: fine + 1 }, (_, i) => {
        const up = (i / fine) * PI;
        return Array.from({ length: fine * 2 + 1 }, (_, k) => {
          const a = (k / fine) * PI;
          const normal: Three = [sin(up) * cos(a), cos(up), sin(up) * sin(a)];
          const at: Three = [
            x + normal[0] * radius,
            y + normal[1] * radius,
            z + normal[2] * radius,
          ];
          return { at, normal };
        });
      }).flat();
      sheet(skin, fine * 2 + 1, points);
      return api;
    },

    /**
     * A stick from one point to another, as thick as `thick` says at every part of its length: `[0, 1, 0]` is
     * a diamond, and `[1, 1]` a rod.
     */
    stick(from: Three, to: Three, thick: readonly number[], skin: Skin, sides = 12) {
      const way = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
      const l = hypot(...way);
      const [dx, dy, dz] = [way[0] / l, way[1] / l, way[2] / l];
      // Two directions at right angles to it.
      const flat = hypot(dx, dz);
      const [ax, ay, az] = flat > 0.01 ? [-dz / flat, 0, dx / flat] : [1, 0, 0];
      const [bx, by, bz] = [dy * az - dz * ay, dz * ax - dx * az, dx * ay - dy * ax];
      const points = thick.flatMap((r, i) => {
        const part = i / (thick.length - 1);
        const [before, after] = [
          thick[Math.max(0, i - 1)],
          thick[Math.min(thick.length - 1, i + 1)],
        ];
        // It gets thinner to the ends, so the normal leans over.
        const lean = (((before ?? r) - (after ?? r)) * (thick.length - 1)) / (l * 2);
        return Array.from({ length: sides + 1 }, (_, k) => {
          const a = (k / sides) * PI * 2;
          const [c, s] = [cos(a), sin(a)];
          const [nx, ny, nz] = [ax * c + bx * s, ay * c + by * s, az * c + bz * s];
          return {
            at: [
              from[0] + way[0] * part + nx * r,
              from[1] + way[1] * part + ny * r,
              from[2] + way[2] * part + nz * r,
            ] as Three,
            normal: [nx + dx * lean, ny + dy * lean, nz + dz * lean] as Three,
          };
        });
      });
      sheet(skin, sides + 1, points);
      return api;
    },

    /** An upright plate with a round top: from one point to another, both at its foot. */
    plate(from: Three, to: Three, high: number, half: number, skin: Skin) {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const l = hypot(dx, dz);
      const [nx, nz] = [-dz / l, dx / l];
      // Up one side, over the top, and down the other side.
      const over = Array.from({ length: 5 }, (_, k) => {
        const a = (k / 4) * PI;
        return { off: cos(a), up: high - half + sin(a) * half, n: [cos(a), sin(a)] as const };
      });
      const side = [
        { off: 1, up: 0, n: [1, 0] as const },
        ...over,
        { off: -1, up: 0, n: [-1, 0] as const },
      ];
      const points = side.flatMap(({ off, up, n }) =>
        [from, to].map((p) => ({
          at: [p[0] + nx * off * half, p[1] + up, p[2] + nz * off * half] as Three,
          normal: [nx * n[0], n[1], nz * n[0]] as Three,
        })),
      );
      sheet(skin, 2, points);
      return api;
    },

    done: () => ({ vertices: new Float32Array(vertices), indices: new Uint16Array(indices) }),
  };
  return api;
}
