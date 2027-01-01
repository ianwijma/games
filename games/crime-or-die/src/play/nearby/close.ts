/** How far anybody looks round a spot, and what a building is called: `play/nearby.ts` and the files beside this one share it. */
import type { House } from "../../map/finder";

/** Metres round a spot where walls and parked cars are looked at. */
export const CLOSE = 34;
export const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
/** Metres: what of a building is thinner than this is a part of the wall beside it. */
export const STRIP = 1.3;

/** The name of a building, as `homeOf` gives it. */
export const idOf = (h: House): string => `${h.island}:${h.index}`;
