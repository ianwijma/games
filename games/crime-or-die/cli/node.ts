/** What the CLI needs from the generator. Loaded in Node, so no picture and no browser is involved. */
export * from "../src/map/index";
export * from "../src/sketch/index";
export { EXAMPLE, LANDMARK_SAMPLES, MOUNTAIN, ZONE_SAMPLES } from "../src/sketcher/example";
export { inspect } from "./inspect";
export { allPlaces, type Place, placesLike, TOUR } from "./places";
