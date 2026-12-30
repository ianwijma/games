/** How fast something on the ground goes. */
import type { Box } from "./car";

const { cos, hypot, sin } = Math;

export const speedOf = (b: Box): number => hypot(b.vx, b.vy);
/** Metres per second forwards. Less than zero is backwards. */
export const forwards = (b: Box): number => b.vx * cos(b.dir) + b.vy * sin(b.dir);
