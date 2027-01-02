/** Safehouses give what lies around them: one at the water has a jetty, and one in a street has none. What a whole city gets: `zones.test.ts`. */
import { expect, test } from "vitest";
import { Rng } from "./num";
import { type Candidate, choosePlaces } from "./places";
import type { Plan } from "./plan";
import { ZONES } from "./settings";
import { withSettings } from "./testing/testmap";
import { FIELD_EDGE } from "./towngate";
import { type Coast, type Ground, SHORE, type Water } from "./types";

/** Two houses, 2 km apart, with the middle of the town between them. Only the first one lies at the river. */
const HOUSES = [-1000, 1000].map(
  (x, building): Candidate => ({
    ...{ building, x, y: 0, zone: ZONES.indexOf("suburbs"), size: 1000, main: false, district: -1 },
  }),
);
/** From north to south, 20 m wide, with its middle 60 m behind that house. */
const RIVER: Water = {
  ...{ kind: "river", banks: [20, 20], road: 3, town: [0, 10], rises: false, wild: 0, deep: 2.6 },
  ramps: [],
  // x, y, half as wide as the water, and a metre to the left and one to the right.
  line: Float32Array.from(
    Array.from({ length: 11 }, (_, i) => [-1060, (i - 5) * 40, 10, -1, 0, 1, 0]).flat(),
  ),
};
/** The safehouses of a town with these two houses, and with nothing else. */
function homesIn(waters: Water[], kind: number) {
  const settings = withSettings({
    ...{ "bank-density": 0, "emergency-services": 0, "car-services": 0, stores: 0, jumps: 0 },
    safehouses: 1,
  });
  // Far away, so the shore is at neither of them.
  const shore = Float32Array.of(9000, 0, 0, 9000, -9000, 0);
  const coast = { shore, city: shore, shoreKind: new Uint8Array(3).fill(kind) } as unknown as Coast;
  const ground = { waters, districts: [] } as unknown as Ground;
  const plan = { index: 0, theme: -1, mean: 2000 } as Plan;
  const given = [
    settings,
    plan,
    coast,
    ground,
    [],
    HOUSES,
    [],
    [],
    [0, 0],
    new Rng(1, 54),
  ] as const;
  const places = choosePlaces(...(given as unknown as Parameters<typeof choosePlaces>));
  return places.map((p) => `${p.kind} ${p.building}`).sort();
}

test("without a sea a safehouse that happens to lie at a river has a jetty, and the other one has none", () => {
  expect(homesIn([RIVER], FIELD_EDGE)).toEqual(["jetty 0", "safehouse 0", "safehouse 1"]);
  expect(homesIn([], FIELD_EDGE)).toEqual(["safehouse 0", "safehouse 1"]);
});

test("with a sea all round every safehouse lies at the water", () => {
  expect(homesIn([RIVER], SHORE.park)).toEqual(["jetty 0", "safehouse 0"]);
  expect(homesIn([], SHORE.park)).toEqual([]);
});
