/**
 * Flower beds. On the ground they are only paint. Here they get a low stone edge and plants with some
 * height. You step over the edge and walk through: nothing of this stops anybody.
 */
import { hash, unit } from "../map/num";
import { holds, type Poly, polyAt } from "../map/poly";
import { type City, PATH } from "../map/types";
import type { Colour, Solids } from "./solids";

export interface Bed {
  shape: Poly;
  seed: number;
}

export function bedsOf(city: City): Bed[] {
  return city.islands.flatMap(({ paths }, n) =>
    Array.from(paths.kind).flatMap((kind, i): Bed[] =>
      kind === PATH.flowers
        ? [{ shape: polyAt(paths, i), seed: hash(city.thingSeed, n, i, 611) }]
        : [],
    ),
  );
}

const STONE: Colour = [176, 164, 158];
const PETALS: Colour[] = [
  [214, 86, 112],
  [232, 178, 82],
  [166, 128, 210],
  [238, 226, 214],
];
const LEAF: Colour = [58, 116, 66];
/** Metres high and wide of the edge, metres between two plants, and the most in one bed. */
const [HIGH, WIDE, APART, MOST] = [0.14, 0.24, 0.8, 110];

export function drawBed(s: Solids, { shape, seed }: Bed) {
  const { x, y } = shape;
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = [x[i] as number, y[i] as number];
    const [ex, ey] = [(x[j] as number) - ax, (y[j] as number) - ay];
    const long = Math.hypot(ex, ey);
    if (long < 0.05) continue;
    const half = WIDE / 2;
    s.at(ax, ay, ex / long, ey / long).box([-half, long + half], [-half, half], [0, HIGH], STONE);
  }
  const [x0, x1] = [Math.min(...x), Math.max(...x)];
  const [y0, y1] = [Math.min(...y), Math.max(...y)];
  // A very big bed gets its plants further apart.
  const step = Math.max(APART, Math.sqrt(((x1 - x0) * (y1 - y0)) / MOST));
  let k = 0;
  for (let px = x0 + step * 0.6; px < x1 - 0.4; px += step) {
    for (let py = y0 + step * 0.6; py < y1 - 0.4; py += step) {
      const roll = (q: number) => unit(hash(seed, k, q, 3));
      k++;
      const [qx, qy] = [px + (roll(1) - 0.5) * step * 0.5, py + (roll(2) - 0.5) * step * 0.5];
      if (!holds(shape, qx, qy)) continue;
      const [r, high] = [0.14 + roll(3) * 0.1, 0.22 + roll(4) * 0.26];
      const o = s.at(qx, qy);
      o.box([-r, r], [-r, r], [0, high], LEAF);
      const c = PETALS[Math.floor(roll(5) * PETALS.length)] as Colour;
      o.box([-r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [high, high + 0.08], c);
    }
  }
}
