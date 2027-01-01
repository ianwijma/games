/** A sack: on the ground, on a pallet, and on somebody's back. */
import type { JobSight } from "../features/jobs/types";
import type { Colour, Solids } from "./solids";

/** The cloth, the rope round it, and the light that points things out. */
const CLOTH: Readonly<Record<JobSight["looks"], Colour>> = {
  canvas: [206, 178, 128],
  powder: [238, 242, 250],
};
const ROPE: Readonly<Record<JobSight["looks"], Colour>> = {
  canvas: [120, 84, 50],
  powder: [84, 150, 214],
};
export type Looks = JobSight["looks"];

/** One sack that stands on `z`, so many metres before and beside whoever it belongs to. */
export function sack(o: Solids, looks: Looks, z: number, size = 1, a = 0, b = 0) {
  const r = 0.27 * size;
  const [cloth, rope] = [CLOTH[looks], ROPE[looks]];
  o.round(a, b, r, [z, z + 0.42 * size], cloth);
  o.round(a, b, r * 0.62, [z + 0.42 * size, z + 0.5 * size], rope);
  o.round(a, b, r * 0.8, [z + 0.5 * size, z + 0.6 * size], cloth);
}
/** Over the shoulder of somebody who stands here with their face along `a`. */
export function sackOn(o: Solids, z: number, looks: Looks = "canvas") {
  sack(o, looks, z + 1.18, 1.2, -0.34, 0.12);
}
