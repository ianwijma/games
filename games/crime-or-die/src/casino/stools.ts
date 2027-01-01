/** Where the stools of a machine or a table stand, in the ways that more games have. Pure. */

/** From the middle of the thing: metres along it, and away from who works behind it. And which way they look. */
export type Stool = readonly [along: number, off: number, da: number, db: number];
/** One, right before a machine against the wall. */
export const BEFORE: readonly Stool[] = [[0, -0.42, 0, 1]];
/** So many in a circle, `r` metres from the middle, the first one at so many radians. */
export const round = (count: number, r: number, from = 0): Stool[] =>
  Array.from({ length: count }, (_, k): Stool => {
    const t = (k / count) * Math.PI * 2 + from;
    return [Math.cos(t) * r, Math.sin(t) * r, -Math.cos(t), -Math.sin(t)];
  });
/** Five on the round side of half a table, as `half` in `draw/games/blackjack.ts`. They look at the dealer. */
export const HALF: readonly Stool[] = Array.from({ length: 5 }, (_, k): Stool => {
  const t = Math.PI * (0.14 + k * 0.18);
  const [along, off] = [-Math.cos(t) * 1.02, -Math.sin(t) * 0.86 - 0.02];
  const far = Math.hypot(along, off - 0.3);
  return [along, off, -along / far, (0.3 - off) / far];
});
/** Next to each other along the front, so many metres before its middle. */
export const row = (at: readonly number[], off: number): Stool[] =>
  at.map((along): Stool => [along, off, 0, 1]);
