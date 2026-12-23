/** The map maker. Pure: no screen, no React. The map generator page and the game both use it. */
export { type Board, type BoardLine, boardOf, titleOf } from "./board";
export { DESIGNS, type Design, type Part } from "./designs";
export { Assembly, generate, makeCity } from "./generate";
export { LANDMARK_SPOT } from "./landmarks";
export { type FromLink, fromQuery, GENERATOR_VERSION, type LinkExtras, toQuery } from "./link";
export { Ways } from "./network";
export { PRESETS, type Preset } from "./presets";
export * from "./settings";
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
export { along, EXPRESS_HIGH, STOP_LONG, systemsOf, TRAM_HALF } from "./transit";
export * from "./types";
