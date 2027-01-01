/** How far two spots are from each other. */

export interface Spot {
  x: number;
  y: number;
}
export const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
