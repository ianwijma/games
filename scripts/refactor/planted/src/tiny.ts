/** Only for `plant.test.mjs`: something small to plant a mistake in, with a real run of Vitest. */
const MOST = 3;

export function most(n: number): number {
  if (n > MOST) return MOST;
  return n;
}
/** Nobody tests this one. */
export function least(n: number): number {
  return n < 0 ? 0 : n;
}
