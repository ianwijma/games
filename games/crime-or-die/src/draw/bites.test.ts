/** Two holes beside each other in a front are one room, so no wall runs through the car that stands there. */
import { expect, test } from "vitest";
import type { Bite } from "../play/bites";
import { drawBite } from "./bites";
import { Solids } from "./solids";

const bite = (n: number): Bite => ({
  ...{ key: `bite:0:5:0:0:${n}`, x: 0, y: 0, dir: Math.PI / 2 },
  ...{ long: 4.2, wide: 3.8, high: 6, walls: 6, through: false },
});
const count = (gone: string[]) => {
  const s = new Solids();
  drawBite(s, bite(3), new Set(gone));
  return s.out.done().byteLength;
};

test("the wall between two holes is gone, on either side", () => {
  const alone = count(["bite:0:5:0:0:3"]);
  const left = count(["bite:0:5:0:0:3", "bite:0:5:0:0:4"]);
  const right = count(["bite:0:5:0:0:3", "bite:0:5:0:0:2"]);
  const both = count(["bite:0:5:0:0:2", "bite:0:5:0:0:3", "bite:0:5:0:0:4"]);
  expect(left).toBeLessThan(alone);
  expect(right).toBe(left);
  expect(alone - both).toBe(2 * (alone - left));
  // Another house has nothing to do with it.
  expect(count(["bite:0:6:0:0:4"])).toBe(alone);
});
