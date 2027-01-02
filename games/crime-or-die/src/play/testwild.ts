/**
 * For tests of what changes on a land: one of 18 km wide, 50.4 km from the city, with dense forest everywhere and nothing to draw. And
 * somebody who walks through it for as many metres as you like.
 */
import type { Land, LandMaker } from "../map/land";
import { GRAIN } from "../map/middle";
import { cos, Rng, sin } from "../map/num";

export const WILD: Land = {
  ...{ key: "wild", seed: 9 },
  ...{ middle: { x: 60 * GRAIN, y: 0 }, reach: 9000 },
};
const nothing = (): never => {
  throw new Error("Nobody draws this one");
};
export const wildMaker: LandMaker = {
  plan: () => ({
    shores: [],
    hills: { x: 0, y: 0, cell: 16, wide: 2, high: 2, up: new Float32Array(4) },
  }),
  soil: () => "dense",
  piece: nothing,
  far: nothing,
};

/** Every half metre of a way that bends, from the middle of that land. `bend`: how much, 0.05 is somebody who knows where to go. */
export function way(metres: number, bend = 0.05): [x: number, y: number][] {
  const dice = new Rng(WILD.seed, 12);
  const out: [number, number][] = [];
  let [x, y, dir] = [WILD.middle.x, WILD.middle.y, 0.7];
  for (let m = 0; m < metres; m += 0.5) {
    dir += (dice.next() - 0.5) * bend;
    // Before the edge of the land they turn round, or the rest of the way is in the sea.
    if (Math.hypot(x - WILD.middle.x, y - WILD.middle.y) > 6000) dir += 0.02;
    [x, y] = [x + cos(dir) * 0.5, y + sin(dir) * 0.5];
    out.push([x, y]);
  }
  return out;
}
