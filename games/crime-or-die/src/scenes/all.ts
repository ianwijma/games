/** Every scene, in the order they are played. Written by hand: no scene adds itself. */
import { EXAMPLE } from "./example";
import { INDOORS } from "./indoors";
import type { Scene } from "./kit";
import { LAW } from "./law";
import { ROAD } from "./road";
import { WATER } from "./water";

export { compareAll, isFine, tell, toLines } from "./compare";
export { play } from "./kit";
export { short, unused } from "./print";

export const ALL: readonly Scene[] = [EXAMPLE, ...ROAD, ...WATER, ...LAW, ...INDOORS];
