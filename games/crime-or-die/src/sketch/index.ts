/** Maps from a drawing or from a real place. Pure: no screen and no network. */
export {
  generateSketch,
  makeSketchCity,
  SKETCH_DEFAULTS,
  SKETCH_OPTIONS,
  type SketchOptions,
  type SketchReport,
  STANDARD,
} from "./city";
export { type Building, type Guess, guessAt, guessFrom } from "./guess";
export { boxOf, CREDIT, isRegion, type Land, type Place, question, sketchOf } from "./osm";
export * from "./sketch";
export type { Climate } from "./world";
