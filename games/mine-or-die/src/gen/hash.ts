/**
 * The generator's only source of randomness: a seeded 32-bit hash. Integer maths only (`Math.imul`,
 * shifts, `^`), so every browser and Node give the same bits. No `Math.sin`, `Math.cos`, `Math.pow`
 * or the like anywhere in `src/gen/` (a test greps for them).
 */

const C1 = 0xcc9e2d51;
const C2 = 0x1b873593;

function round(h: number, word: number): number {
  let k = Math.imul(word, C1);
  k = (k << 15) | (k >>> 17);
  k = Math.imul(k, C2);
  h ^= k;
  h = (h << 13) | (h >>> 19);
  return (Math.imul(h, 5) + 0xe6546b64) | 0;
}

/**
 * An unsigned 32-bit hash of four whole numbers (below 2^31 each; the generator keeps them below
 * 2^22). Murmur3's body and finish over four words.
 */
export function hash(seed: number, a: number, b: number, c: number): number {
  let h = round(0, seed | 0);
  h = round(h, a | 0);
  h = round(h, b | 0);
  h = round(h, c | 0);
  h ^= 16;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

const TWO_32 = 4294967296;

/** A hash as a number in [0, 1). */
export function unit(h: number): number {
  return h / TWO_32;
}
