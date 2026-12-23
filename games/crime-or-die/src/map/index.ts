/** The map maker. Pure: no screen, no React. The map generator page and the game both use it. */
export { DESIGNS, type Design, type Part } from "./designs";
export { generate, makeCity } from "./generate";
export * from "./landmarks";
export { type FromLink, fromQuery, GENERATOR_VERSION, type LinkExtras, toQuery } from "./link";
export { PRESETS, type Preset } from "./presets";
export * from "./settings";
export * from "./terrain";
export {
  CAR_WIDTH,
  type Life,
  measure,
  SPOT_LIFE,
  THINGS,
  type ThingKind,
  type Totals,
  thingsOnBlock,
  thingsOnLot,
} from "./things";
export * from "./types";
export * from "./weather";
