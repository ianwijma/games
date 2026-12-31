/** Only for `plant/alone.test.mjs`: green while all mistakes are asked at once, and red in a process of its own. */
import { expect, test } from "vitest";

test("it is not alone", () => {
  expect(process.env.PLANT_TOWN).toBeDefined();
});
