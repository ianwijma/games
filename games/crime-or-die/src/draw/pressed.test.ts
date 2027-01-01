/** From when on a car in the press is a cube, so nobody draws the car itself any more. */
import { expect, test } from "vitest";
import { carOn, dealersAt, padOf } from "../features/dealers/testdealers";
import type { World } from "../play/world";
import { isCube } from "./pressed";

test("three quarters of the way, when the jaws close: only that car, and only in a press", () => {
  const [press, chop] = [padOf("press"), padOf("chop", { x: 300 })];
  const { dealers } = dealersAt(press, chop);
  const world = { dealers } as unknown as World;
  const [one, two, three] = [carOn("merrow"), carOn("merrow"), carOn("merrow")];
  dealers.start(chop, two);
  dealers.start(press, one);
  const now = () => [one, two, three].map((car) => isCube(world, car));
  expect(now()).toEqual([false, false, false]);
  dealers.goesOn(1.94);
  expect(now()).toEqual([false, false, false]);
  dealers.goesOn(0.02);
  expect(now()).toEqual([true, false, false]);
  // When it is done the cube lies beside it, and nobody asks any more.
  dealers.goesOn(3);
  expect([now(), dealers.cubes.length]).toEqual([[false, false, false], 1]);
});
