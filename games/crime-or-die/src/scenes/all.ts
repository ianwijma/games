/** Every scene, in the order they are played. Written by hand: no scene adds itself. */
import * as door from "./door";
import { EXAMPLE } from "./example";
import { INDOORS } from "./indoors";
import type { Scene } from "./kit";
import { LAW } from "./law";
import { ROAD } from "./road";
import { WATER } from "./water";

export { compareAll, tell } from "./compare";
export { play } from "./kit";
export { short } from "./print";

export const ALL: readonly Scene[] = [EXAMPLE, ...ROAD, ...WATER, ...LAW, ...INDOORS];
/** What the game gives the scenes on this side: see `compareAll`. */
export const DOOR: readonly string[] = Object.keys(door).sort();
