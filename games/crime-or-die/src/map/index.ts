/** The map maker. Pure: no screen, no React. The map generator page and the game both use it. */
export { DESIGNS, type Design, type Part } from "./designs";
export { Assembly, generate, makeCity } from "./generate";
export { type FromLink, fromQuery, GENERATOR_VERSION, type LinkExtras, toQuery } from "./link";
export { PRESETS, type Preset } from "./presets";
export * from "./settings";
export { LANDMARK_SPOT } from "./landmarks";
export { Stream } from "./stream";
export { heightAt } from "./terrain";
export { THEMES, type Theme } from "./themes";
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
