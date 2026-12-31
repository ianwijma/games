/** How far you see while you drive (row 12, feedback 324). */
import { expect, test } from "vitest";
import { reachAt } from "./reach";

test("the faster you drive the further you see, evenly, and at 200 km/h twice as far", () => {
  const at = (kmh: number) => Math.round(reachAt(kmh / 3.6));
  expect([0, 50, 100, 150, 200].map(at)).toEqual([44, 55, 66, 77, 88]);
  // Nitro goes a bit further, and then it is enough.
  expect(at(250)).toBe(99);
  expect(at(400)).toBe(99);
});
