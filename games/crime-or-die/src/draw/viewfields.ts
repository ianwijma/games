/** How each kind of list that a view draws lies on the graphics card. `place` is the `location` in `shaders/`. */
import type { Field } from "./gl";

export const GROUND_FIELDS: Field[] = [
  { place: 0, size: 2 },
  { place: 1, size: 4, bytes: true },
];
export const ROAD_FIELDS: Field[] = [
  { place: 0, size: 2 },
  { place: 1, size: 4 },
  { place: 2, size: 1 },
  { place: 3, size: 4, bytes: true },
];
export const BOX_FIELDS: Field[] = [
  { place: 0, size: 3 },
  { place: 1, size: 3 },
];
export const BUILDING_FIELDS: Field[] = [
  { place: 2, size: 4 },
  { place: 3, size: 4 },
  { place: 4, size: 4 },
];
export const SQUARE_FIELDS: Field[] = [{ place: 0, size: 2 }];
export const SPRITE_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 4 },
  { place: 3, size: 4, bytes: true },
];
/** A heap of leaves: see `leaves.ts`. Half of a sprite, because a forest has so many. */
export const LEAF_FIELDS: Field[] = [
  { place: 1, size: 2 },
  { place: 2, size: 4, bytes: true },
  { place: 3, size: 4, bytes: true },
];
export const SOLID_FIELDS: Field[] = [
  { place: 2, size: 4 },
  { place: 3, size: 4 },
  { place: 4, size: 1 },
  { place: 6, size: 1 },
  { place: 5, size: 4, bytes: true },
];
/** The same for what is turned in space: also its side and its top. */
export const TILTED_FIELDS: Field[] = [
  ...SOLID_FIELDS.slice(0, 4),
  { place: 7, size: 3 },
  { place: 8, size: 3 },
  { place: 5, size: 4, bytes: true },
];
export const SPORT_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 3 },
];
export const GLOW_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 3 },
  { place: 3, size: 4, bytes: true },
];

export const SIGN_FIELDS: Field[] = [
  { place: 1, size: 4 },
  { place: 2, size: 4 },
  { place: 3, size: 4 },
  { place: 4, size: 4, bytes: true },
];

/** Bytes of one pool of light: see `GLOW_FIELDS`. */
export const GLOW_BYTES = 32;
