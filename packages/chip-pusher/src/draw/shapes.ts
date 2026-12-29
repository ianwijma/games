import { boxShape } from "@games/stage";

/**
 * The shapes as triangles. A chip and a card are drawn many times, each vertex is `PIECE` numbers:
 * place, normal, place on the picture, and which side it is.
 */
export interface Shape {
  vertices: Float32Array;
  indices: Uint16Array;
}

export const PIECE = 9;
/** The last number of a vertex. `around`: a side of a box that may have a picture. */
export const SIDE = { edge: 0, face: 1, back: 2, around: 3 } as const;

/** Rings of points around the middle, joined to strips. */
function rings(sides: number) {
  const vertices: number[] = [];
  const indices: number[] = [];
  return {
    vertices,
    indices,
    /** From one ring to the next, seen from outside with the first one on top. */
    strip(a: number, b: number) {
      for (let k = 0; k < sides; k++) {
        const l = (k + 1) % sides;
        indices.push(a + k, a + l, b + k, b + k, a + l, b + l);
      }
    },
    fan(middle: number, ring: number, up: boolean) {
      for (let k = 0; k < sides; k++) {
        const l = (k + 1) % sides;
        if (up) indices.push(middle, ring + l, ring + k);
        else indices.push(middle, ring + k, ring + l);
      }
    },
    done: (): Shape => ({
      vertices: new Float32Array(vertices),
      indices: new Uint16Array(indices),
    }),
  };
}

/** A chip with a bevel. The picture lies on both faces, and its rim goes on over the side. */
export function chipShape(
  { radius, height, bevel }: { radius: number; height: number; bevel: number },
  sides = 40,
): Shape {
  const h = height / 2;
  const r = rings(sides);
  const ring = (rad: number, y: number, ny: number, seen: number, mirror: 1 | -1, side: number) => {
    const first = r.vertices.length / PIECE;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const [x, z] = [Math.cos(a), Math.sin(a)];
      const flat = Math.sqrt(1 - ny * ny);
      r.vertices.push(x * rad, y, z * rad, x * flat, ny, z * flat);
      r.vertices.push(0.5 + (x * seen * mirror) / 2, 0.5 + (z * seen) / 2, side);
    }
    return first;
  };
  const middle = (y: number, side: number) => {
    r.vertices.push(0, y, 0, 0, Math.sign(y), 0, 0.5, 0.5, side);
    return r.vertices.length / PIECE - 1;
  };
  const inner = radius - bevel;
  const rim = 0.985;
  r.fan(middle(h, SIDE.face), ring(inner, h, 1, inner / radius, 1, SIDE.face), true);
  const bent = Math.SQRT1_2;
  const a = ring(inner, h, bent, rim, 1, SIDE.edge);
  const b = ring(radius, h - bevel, bent, rim, 1, SIDE.edge);
  const c = ring(radius, h - bevel, 0, rim, 1, SIDE.edge);
  const d = ring(radius, bevel - h, 0, rim, 1, SIDE.edge);
  const e = ring(radius, bevel - h, -bent, rim, 1, SIDE.edge);
  const f = ring(inner, -h, -bent, rim, 1, SIDE.edge);
  r.strip(a, b);
  r.strip(c, d);
  r.strip(e, f);
  r.fan(middle(-h, SIDE.back), ring(inner, -h, -1, inner / radius, -1, SIDE.back), false);
  return r.done();
}

/** A card with round corners. `width` lies along x, `long` along z. Its face looks up. */
export function cardShape(
  { width, height, long }: { width: number; height: number; long: number },
  corner = 0.32,
): Shape {
  const steps = 5;
  const outline: [number, number, number, number][] = [];
  for (const [sx, sz, from] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ] as const) {
    for (let k = 0; k < steps; k++) {
      const a = ((from + k / (steps - 1)) * Math.PI) / 2;
      const [nx, nz] = [Math.cos(a), Math.sin(a)];
      outline.push([
        sx * (width / 2 - corner) + nx * corner,
        sz * (long / 2 - corner) + nz * corner,
        nx,
        nz,
      ]);
    }
  }
  const r = rings(outline.length);
  const h = height / 2;
  const ring = (y: number, ny: number, mirror: 1 | -1, side: number) => {
    const first = r.vertices.length / PIECE;
    for (const [x, z, nx, nz] of outline) {
      const flat = ny === 0 ? 1 : 0;
      r.vertices.push(x, y, z, nx * flat, ny, nz * flat);
      r.vertices.push(0.5 + (x / width) * mirror, 0.5 + z / long, side);
    }
    return first;
  };
  const middle = (y: number, side: number) => {
    r.vertices.push(0, y, 0, 0, Math.sign(y), 0, 0.5, 0.5, side);
    return r.vertices.length / PIECE - 1;
  };
  r.fan(middle(h, SIDE.face), ring(h, 1, 1, SIDE.face), true);
  r.strip(ring(h, 0, 1, SIDE.edge), ring(-h, 0, 1, SIDE.edge));
  r.fan(middle(-h, SIDE.back), ring(-h, -1, -1, SIDE.back), false);
  return r.done();
}

type Three = [number, number, number];

/**
 * A thick prize: a box, with the same picture places on its face and its back as a card. Its four sides
 * share one picture. The upper half of that is for the long sides, the lower half for the short ones, and
 * from outside each of them stands upright when the face is on top.
 */
export function crateShape(
  { width, height, long }: { width: number; height: number; long: number },
  round: number,
): Shape {
  const vertices: number[] = [];
  const half = [width / 2, height / 2, long / 2] as const;
  const from = half.map((v) => -v) as Three;
  const indices = boxShape(from, [...half], round, 0, ([x, y, z], normal, axis, side) => {
    const [u, down] = [side * (axis === 0 ? -z / long : x / width), 0.5 - y / height];
    const picture =
      axis === 1
        ? [0.5 + u, 0.5 + z / long, side > 0 ? SIDE.face : SIDE.back]
        : [0.5 + u, down / 2 + (axis === 0 ? 0 : 0.5), SIDE.around];
    vertices.push(x, y, z, ...normal, ...picture);
  });
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
