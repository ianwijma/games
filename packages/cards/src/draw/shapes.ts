/** A card and a chip as triangles. Where every point goes is worked out in the shader. */
import type { Triangles } from "@games/stage";
import { CARD } from "../motion/card";
import { CHIP } from "../motion/chip";

/** Of every point of a card: `u`, `v` and which side, and then which way is out of its edge. */
export const CARD_POINT = [3, 2] as const;
/** Of every point of a chip: its place, its normal, and its place on the picture and the side. */
export const CHIP_POINT = [3, 3, 3] as const;

const [ACROSS, ALONG, ROUND] = [10, 14, 4] as const;

/** The rows of a card from top to bottom: how far down (`v`), and how wide it is there. */
function rows(): { v: number; wide: number }[] {
  const { width, long, corner } = CARD;
  /** From the very edge to where the round corners end and it is as wide as it gets. */
  const top = Array.from({ length: ROUND + 1 }, (_, k) => {
    const a = (1 - k / ROUND) * (Math.PI / 2);
    return {
      v: (corner * (1 - Math.sin(a))) / long - 0.5,
      wide: 1 - (2 * corner * (1 - Math.cos(a))) / width,
    };
  });
  const last = (top.at(-1) as { v: number }).v;
  const middle = Array.from({ length: ALONG - 1 }, (_, k) => ({
    v: last + ((k + 1) / ALONG) * -2 * last,
    wide: 1,
  }));
  return [...top, ...middle, ...top.map(({ v, wide }) => ({ v: -v, wide })).reverse()];
}

/** Two sheets with a thin side in between, fine enough to bend. */
export function cardShape(): Triangles {
  const vertices: number[] = [];
  const indices: number[] = [];
  const all = rows();
  const wide = ACROSS + 1;
  for (const up of [1, -1]) {
    const first = vertices.length / 5;
    for (const { v, wide: part } of all) {
      for (let k = 0; k < wide; k++) vertices.push((k / ACROSS - 0.5) * part, v, up, 0, 0);
    }
    for (let i = 0; i < all.length - 1; i++) {
      for (let k = 0; k < ACROSS; k++) {
        const p = first + i * wide + k;
        const q = p + wide;
        if (up > 0) indices.push(p, q, p + 1, p + 1, q, q + 1);
        else indices.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  }
  // Round the edge: down on the right, and up on the left.
  const edge = [
    ...all.map(({ v, wide: part }) => [part / 2, v] as const),
    ...all.map(({ v, wide: part }) => [-part / 2, v] as const).reverse(),
  ];
  const first = vertices.length / 5;
  for (const [k, [u, v]] of edge.entries()) {
    const [before, after] = [edge.at(k - 1) ?? [u, v], edge[(k + 1) % edge.length] ?? [u, v]];
    // At right angles to the line between its neighbours.
    const dx = (after[0] - before[0]) * CARD.width;
    const dz = (after[1] - before[1]) * CARD.long;
    const l = Math.hypot(dx, dz) || 1;
    for (const up of [1, -1]) vertices.push(u, v, up * 0.999, dz / l, -dx / l);
  }
  for (let k = 0; k < edge.length; k++) {
    const p = first + k * 2;
    const q = first + ((k + 1) % edge.length) * 2;
    indices.push(p, q, p + 1, q, q + 1, p + 1);
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

/** Which side of a chip a point belongs to: its edge has the picture of the rim. */
const [EDGE, FACE] = [0, 1] as const;

/** A chip with a bevel. The picture lies on both faces, and its rim goes on over the side. */
export function chipShape(sides = 36): Triangles {
  const vertices: number[] = [];
  const indices: number[] = [];
  const { radius } = CHIP;
  const [h, bevel] = [CHIP.thick / 2, 0.05];
  const ring = (r: number, y: number, up: number, seen: number, side: number) => {
    const first = vertices.length / 9;
    const flat = Math.sqrt(1 - up * up);
    for (let k = 0; k < sides; k++) {
      const [x, z] = [
        Math.cos((k / sides) * 2 * Math.PI),
        Math.sin((k / sides) * 2 * Math.PI),
      ] as const;
      vertices.push(x * r, y, z * r, x * flat, up, z * flat);
      vertices.push(0.5 + (x * seen) / 2, 0.5 + (z * seen) / 2, side);
    }
    return first;
  };
  const strip = (a: number, b: number) => {
    for (let k = 0; k < sides; k++) {
      const l = (k + 1) % sides;
      indices.push(a + k, a + l, b + k, b + k, a + l, b + l);
    }
  };
  for (const up of [1, -1]) {
    const middle = vertices.length / 9;
    vertices.push(0, up * h, 0, 0, up, 0, 0.5, 0.5, FACE);
    const face = ring(radius - bevel, up * h, up, (radius - bevel) / radius, FACE);
    for (let k = 0; k < sides; k++) {
      const l = (k + 1) % sides;
      if (up > 0) indices.push(middle, face + l, face + k);
      else indices.push(middle, face + k, face + l);
    }
  }
  const rim = 0.985;
  const slant = Math.SQRT1_2;
  strip(ring(radius - bevel, h, slant, rim, EDGE), ring(radius, h - bevel, slant, rim, EDGE));
  strip(ring(radius, h - bevel, 0, rim, EDGE), ring(radius, bevel - h, 0, rim, EDGE));
  strip(ring(radius, bevel - h, -slant, rim, EDGE), ring(radius - bevel, -h, -slant, rim, EDGE));
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
