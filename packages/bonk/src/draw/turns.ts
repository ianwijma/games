/** Turns in space, as four numbers. The first is the part that is no turn. */
import type { Point } from "@games/stage";

export type Turned = readonly [w: number, x: number, y: number, z: number];

export const ONE: Turned = [1, 0, 0, 0];
/** Around a line over the width (0), an upright one (1) or one to the player (2), in radians. */
export const about = (axis: 0 | 1 | 2, a: number): Turned => {
  const s = Math.sin(a / 2);
  return [Math.cos(a / 2), axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0];
};
/** Both, and the second one is done first. */
export const both = (a: Turned, b: Turned): Turned => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
/** Where a point goes. */
export const turn = ([w, x, y, z]: Turned, [px, py, pz]: Point): Point => {
  const c: Point = [y * pz - z * py + w * px, z * px - x * pz + w * py, x * py - y * px + w * pz];
  return [
    px + 2 * (y * c[2] - z * c[1]),
    py + 2 * (z * c[0] - x * c[2]),
    pz + 2 * (x * c[1] - y * c[0]),
  ];
};
