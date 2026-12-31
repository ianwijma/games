/** Only for `plant/town.test.mjs`: something that is remembered from one test to the next, and something that can go on for ever. */
const LAST = 2;
const kept: number[] = [];

export function keeps(n: number): number {
  kept.push(n);
  const many = kept.length;
  kept.length = 0;
  return many;
}
export function counts(n: number): number {
  let k = 0;
  while (k < n) k += 1;
  return k;
}
export const ends = (n: number): boolean => n === LAST;
