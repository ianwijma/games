/** Who counts as on board of a container ship, and what stands between two on its deck. To the centimetre. */
import { expect, test } from "vitest";
import { parked } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import type { Guest } from "./guest";
import { isAboard, isClear, isOpen } from "./shipdeck";
import { BOX, HOUSE, SHIP, Vessel } from "./vessel";

const DIR = -2.2;
const ship = new Vessel({ ...parked(vehicleOf(SHIP.name), 40, -30, DIR), dice: 0.4 });
// One container, in the middle.
ship.stacks.splice(0, ship.stacks.length, { a: 5, b: 1, high: 1, dice: 0 });

test("on its deck, or at its wheel", () => {
  const is = (a: number, b: number, hero: object = {}) => {
    const [x, y] = ship.toMap(a, b);
    return isAboard(ship, {
      hero: { x, y, h: SHIP.deck, car: null, rides: null, ...hero },
    } as Guest);
  };
  expect([is(0, 0, { h: 4.55 }), is(0, 0, { h: 4.45 })]).toEqual([true, false]);
  expect([is(0, SHIP.wide / 2 + 1.45), is(0, SHIP.wide / 2 + 1.55)]).toEqual([true, false]);
  const car = {} as never;
  expect([is(0, 0, { car }), is(0, 0, { rides: car })]).toEqual([false, false]);
  expect(is(0, 90, { car: ship.car, h: 0 })).toBe(true);
});

test("the tower and the containers are in the way, and further round them when somebody has to get past", () => {
  const boxes = [
    HOUSE,
    { a0: 5 - BOX.long / 2, a1: 5 + BOX.long / 2, b0: 1 - BOX.wide / 2, b1: 1 + BOX.wide / 2 },
  ];
  for (const { a0, a1, b0, b1 } of boxes) {
    const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
    for (const more of [0, 0.45]) {
      /** Past each of the four sides, so far from it. */
      const past = (off: number) => {
        const far = more + off;
        return [
          isOpen(ship, { a: a0 - far, b: b - 9 }, { a: a0 - far, b: b + 9 }, more),
          isOpen(ship, { a: a1 + far, b: b - 9 }, { a: a1 + far, b: b + 9 }, more),
          isOpen(ship, { a: a - 7, b: b0 - far }, { a: a + 7, b: b0 - far }, more),
          isOpen(ship, { a: a - 7, b: b1 + far }, { a: a + 7, b: b1 + far }, more),
        ];
      };
      expect(past(0.01), `${a} ${more}`).toEqual([true, true, true, true]);
      expect(past(-0.01), `${a} ${more}`).toEqual([false, false, false, false]);
    }
  }
});

test("two see each other when nothing of that is between them on the map", () => {
  const at = (a: number, b: number) => {
    const [x, y] = ship.toMap(a, b);
    return { x, y };
  };
  const side = BOX.wide / 2;
  expect(isClear(ship, at(-5, 1 + side + 0.01), at(15, 1 + side + 0.01))).toBe(true);
  expect(isClear(ship, at(-5, 1 + side - 0.01), at(15, 1 + side - 0.01))).toBe(false);
  expect(isClear(ship, at(5, -4), at(5, 6))).toBe(false);
});
