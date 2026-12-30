/** What the tests of the map share. */
import { defaults, type Settings } from "../settings";
import type { City, Island } from "../types";

export const withSettings = (s: Settings): Settings => ({ ...defaults(), ...s });
export const small = withSettings({
  "island-count": 2,
  "hub-size": 2,
  "island-size-max": 1.5,
  "island-size-min": 1,
});

/** The islands with a whole city on them, so not the islets. */
export const bigOnes = (city: City): Island[] => joined(city).filter((i) => i.theme < 0);
/** Those with a bridge. The others are of one kind each, and have tests of their own. */
export const joined = (city: City): Island[] => city.islands.filter((i) => !i.far);
