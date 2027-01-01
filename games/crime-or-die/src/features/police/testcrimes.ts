/** For the tests of what the police want somebody for, `rules-crimes*.test.ts`: who does something in front of an officer. */
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { CRIMES, type Crime } from "../../play/law";
import { policeLooks } from "../../play/testlooks";
import { PLAIN, testSpot } from "../../play/testspot";

export const WEST = { dx: -1 };
export const SHOP = 5_000_000;

/** A street for one test file: call it once, at the top. `start` puts it back for each test. */
export function beforeTheirEyes() {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const HERE = testSpot(city);
  const start = policeLooks(city, HERE);
  const ALL = Object.keys(CRIMES) as Crime[];
  return { HERE, start, ALL };
}
