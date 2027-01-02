/**
 * For tests of what changes on a land: one of 18 km wide, 50.4 km from the city, with dense forest everywhere and nothing to draw. And
 * somebody who walks through it for as many metres as you like.
 */
import type { Land, LandMaker } from "../map/land";
import { GRAIN } from "../map/middle";
import { way as wayFrom } from "../tools/paths";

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

/** Every half metre of a way that bends, from the middle of that land. They turn round before its edge. */
export const way = (metres: number, bend?: number) => wayFrom(WILD.middle, metres, 6000, bend);
