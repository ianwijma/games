/** Only for `plant.test.mjs`, that runs this with a mistake in `tiny.ts`. */
import { expect, test } from "vitest";
import { least, most } from "./tiny";

test("it stops at three", () => {
  expect([1, 5].map(most)).toEqual([1, 3]);
});
test("nobody looks at what this says", () => {
  least(-1);
});
