/** Two holes beside each other in a front are one room, so no wall runs through the car that stands there. */
import { expect, test } from "vitest";
import { Solids } from "../../draw/solids";
import type { House } from "../../map/finder";
import { type Bite, biteOf } from "../../play/bites";
import { cutOf, drawBite } from "./draw-bites";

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

/** A house of twenty by sixteen metres that is turned on the map, and two holes beside each other on one of its four sides. */
const HOUSE = { ...{ x: 40, y: -7, ux: 0.6, uy: 0.8 }, island: 0, index: 5 } as House;
const BLOCKS = [{ a0: -10, a1: 10, b0: -8, b1: 8, part: 0, high: 6, walls: 6 }];
const pairOn = (side: number) =>
  [1, 2].map((n) => biteOf(HOUSE, BLOCKS, `bite:0:5:0:${side}:${n}`)) as [Bite, Bite];
const between = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

test.each([0, 1, 2, 3])(
  "on side %i a hole is cut out a bit further towards the one beside it",
  (side) => {
    const pair = pairOn(side);
    const [a, b] = pair;
    const gone = new Set(pair.map(({ key }) => key));
    for (const [own, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const cut = cutOf(own, gone);
      expect(cut.wide).toBeGreaterThan(own.wide);
      expect(between(cut, other)).toBeLessThan(between(own, other));
      // Its other end stays where it was.
      expect(between(cut, own)).toBeCloseTo((cut.wide - own.wide) / 2);
      expect(cutOf(own, new Set([own.key]))).toEqual(own);
    }
  },
);

/** Remembers where the walls beside a hole stand: thin, as high as they get, and along the way in. */
class Walls extends Solids {
  readonly walls: { x: number; y: number }[] = [];
  private spot: [number, number, number, number] = [0, 0, 1, 0];
  override at(...given: Parameters<Solids["at"]>): this {
    const [x, y, dx = 1, dy = 0] = given;
    this.spot = [x, y, dx, dy];
    return super.at(...given);
  }
  override box(...given: Parameters<Solids["box"]>) {
    const [[a0, a1], [b0, b1], [, high]] = given;
    if (b1 - b0 < 0.2 && a1 - a0 > 1 && high > 5) {
      const [x, y, dx, dy] = this.spot;
      const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
      this.walls.push({ x: x + dx * a - dy * b, y: y + dy * a + dx * b });
    }
    super.box(...given);
  }
}
test.each([0, 1, 2, 3])(
  "on side %i the wall that is left is the one away from the hole beside it",
  (side) => {
    const pair = pairOn(side);
    const [a, b] = pair;
    const gone = new Set(pair.map(({ key }) => key));
    for (const [own, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const s = new Walls();
      drawBite(s, own, gone);
      expect(s.walls).toHaveLength(1);
      const [left] = s.walls as [{ x: number; y: number }];
      expect(between(left, other)).toBeGreaterThan(between(own, other));
    }
  },
);
