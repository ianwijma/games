/**
 * Numbers that come out the same in every browser. Whole-number hashing (`Math.imul`, shifts, `^`)
 * and plain `+ - * /` and `Math.sqrt` only. `Math.sin`, `Math.cos`, `Math.pow` and friends may differ
 * between engines, so nothing in `src/map/` uses them (a test greps for them).
 */

const { PI } = Math;
export const TAU = PI * 2;
const HALF = PI / 2;

function round(h: number, word: number): number {
  let k = Math.imul(word, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  k = Math.imul(k, 0x1b873593);
  h ^= k;
  h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) | 0;
}

/** An unsigned 32-bit hash of four whole numbers (Murmur3). */
export function hash(seed: number, a: number, b: number, c: number): number {
  let h = round(round(round(round(0, seed | 0), a | 0), b | 0), c | 0);
  h ^= 16;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * One number for a square of a grid, to remember something of it. No two squares have the same one, up to 33 million of them to every side:
 * with squares of a metre that is further than anything can be.
 */
export const squareKey = (i: number, j: number): number =>
  (i + 33_554_432) * 67_108_864 + j + 33_554_432;

/** A hash as a number in [0, 1). */
export const unit = (h: number): number => h / 4294967296;

/** A typed seed ("dusk-4821") as a 32-bit number. */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** A stream of random numbers. Each step of the map has its own, so one step never shifts another. */
export class Rng {
  private i = 0;
  constructor(
    private readonly seed: number,
    private readonly a: number,
    private readonly b = 0,
  ) {}
  /** In [0, 1). */
  next(): number {
    return unit(hash(this.seed, this.a, this.b, this.i++));
  }
  /** In [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }
  /** A whole number in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
}

export function sin(x: number): number {
  let t = x - TAU * Math.floor(x / TAU + 0.5);
  if (t > HALF) t = PI - t;
  else if (t < -HALF) t = -PI - t;
  const s = t * t;
  return (
    t * (1 + s * (-1 / 6 + s * (1 / 120 + s * (-1 / 5040 + s * (1 / 362880 - (s * 1) / 39916800)))))
  );
}

export const cos = (x: number): number => sin(x + HALF);

/** The angle of (x, y) in (-PI, PI], good to about 0.0001. */
export function atan2(y: number, x: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax === 0 && ay === 0) return 0;
  const a = Math.min(ax, ay) / Math.max(ax, ay);
  const s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = HALF - r;
  if (x < 0) r = PI - r;
  return y < 0 ? -r : r;
}

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The smallest turn between two angles, 0 to PI. */
export function turn(a: number, b: number): number {
  const d = a - b;
  return Math.abs(d - TAU * Math.floor(d / TAU + 0.5));
}

/** Smooth noise in [-1, 1] at any point, with `cell` metres between the random corners. */
export function noise(seed: number, channel: number, x: number, y: number, cell: number): number {
  const gx = x / cell;
  const gy = y / cell;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const v00 = unit(hash(seed, channel, ix, iy));
  const v10 = unit(hash(seed, channel, ix + 1, iy));
  const v01 = unit(hash(seed, channel, ix, iy + 1));
  const v11 = unit(hash(seed, channel, ix + 1, iy + 1));
  const top = v00 + (v10 - v00) * sx;
  return (top + (v01 + (v11 - v01) * sx - top) * sy) * 2 - 1;
}

/** Smooth noise in [-1, 1] round a circle: `t` in [0, 1) wraps without a seam. */
export function ringNoise(seed: number, channel: number, t: number, corners: number): number {
  const g = t * corners;
  const i = Math.floor(g);
  const f = g - i;
  const a = unit(hash(seed, channel, i % corners, 7));
  const b = unit(hash(seed, channel, (i + 1) % corners, 7));
  return (a + (b - a) * f * f * (3 - 2 * f)) * 2 - 1;
}
