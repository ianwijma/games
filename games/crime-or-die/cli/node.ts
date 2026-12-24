/** What the CLI needs from the generator. Loaded in Node, so no picture and no browser is involved. */
export { openLevel, packLevel } from "../src/level/index";
export * from "../src/map/index";
export { scoreMap } from "../src/score/score";
export { inspect } from "./inspect";
export { allPlaces, type Place, placesLike, TOUR } from "./places";
