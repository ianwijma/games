/**
 * Sums that come out the same on every device, to the last bit. A browser may round `Math.sin` in its own
 * way, and one bit is enough to send a ball to another pocket. Only + - * / and the square root are the same
 * everywhere, so this uses nothing else. Pure.
 */

export const TURN = 6.283185307179586;

export function sin(angle: number): number {
  // Into a quarter turn around 0, where a short row is exact enough.
  let a = angle - TURN * Math.floor(angle / TURN + 0.5);
  if (a > TURN / 4) a = TURN / 2 - a;
  else if (a < -TURN / 4) a = -TURN / 2 - a;
  const s = a * a;
  let row = 1;
  for (let n = 21; n > 1; n -= 2) row = 1 - (row * s) / (n * (n - 1));
  return a * row;
}
export const cos = (angle: number): number => sin(angle + TURN / 4);

/** Luck from a number: the same number gives the same row, from 0 to 1. */
export function luck(seed: number): () => number {
  let state = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}
