/** That the picture of a claw machine follows the slider for the graphics. */
import { expect, test } from "vitest";
import { DETAILS } from "../../draw/detail";
import { kindsOf } from "./box";
import { clawLook } from "./look";

test("one look gets other pixels when the slider moves, so the machine can stay as it is", () => {
  let pixel = 1;
  const { pixels } = clawLook("shady", kindsOf("shady"), () => pixel);
  const sizes = DETAILS.map((step) => {
    pixel = step.pixel;
    return pixels?.size;
  });
  expect(sizes).toEqual([3, 2, 2, 1]);
});
