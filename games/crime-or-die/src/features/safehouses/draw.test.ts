/**
 * The hatch of a safehouse in the picture, on paper: at the water with its light and its arrows, and inside beside the front door. It goes
 * through the list of the drawers, so it stays as it is when that code moves.
 */
import { expect, test } from "vitest";
import { NAMED } from "../../draw/drawers";
import type { Street } from "../../draw/part";
import { PATTERN } from "../../draw/solids";
import { Calls } from "../../draw/testcalls";
import type { Unit } from "../../shops/unit";
import { BOATS, BOTH, HALL } from "./testdens";
import type { WaterDoor } from "./types";

const door = (unit: Unit, x: number, y: number): WaterDoor => ({ unit, x, y, dx: 0.8, dy: -0.6 });
/** Where something is drawn, and which way it looks. */
const places = (s: Calls) => s.calls.filter((c) => c.startsWith("at "));
const at = (...all: number[]) => `at ${JSON.stringify(all)}`;

/** What somebody at (10, 20) sees of these hatches. */
function street(waterDoors: readonly WaterDoor[], clock = 0, dark = 0) {
  const solids = new Calls();
  const glows: unknown[][] = [];
  const life = { solids, dark, glow: (...all: unknown[]) => void glows.push(all) };
  const world = { hero: { x: 10, y: 20 }, town: { waterDoors } };
  NAMED.waterDoors.street({ life, world, clock } as unknown as Street);
  return { solids, glows };
}
/** What they see of the hatch inside, in this shop. */
function inside(unit: Unit | null, waterDoors: readonly WaterDoor[], gone = 1) {
  const inner = new Calls();
  const indoors = { shop: unit && { unit }, gone };
  NAMED.wayOut.street({ life: { inner }, world: { town: { waterDoors } }, indoors } as never);
  return inner;
}

test("every hatch within 95 metres is there, also over the water, with its own light", () => {
  const [far, close, edge] = [door(HALL, 10, 115.1), door(BOATS, 30, 20), door(HALL, 10, 114.9)];
  const { solids, glows } = street([far, close, edge]);
  expect(places(solids)).toEqual([at(30, 20, 0.8, -0.6), at(10, 114.9, 0.8, -0.6)]);
  expect(glows).toEqual([
    [30, 20, 9, [206, 156, 255, 70]],
    [10, 114.9, 9, [206, 156, 255, 70]],
  ]);
  expect(street([close], 0, 1).glows).toEqual([[30, 20, 9, [206, 156, 255, 150]]]);
  expect(street([]).solids.calls).toEqual([]);
});

test("two arrows run from the water to the hatch, and begin again", () => {
  const points = (clock: number) =>
    street([door(HALL, 30, 20)], clock)
      .solids.calls.filter((c) => c.startsWith("beam "))
      .map((c) => {
        const [from, to, wide, colour, pattern, thick] = JSON.parse(c.slice(5));
        expect([wide, colour, pattern, thick]).toEqual([
          ...[0.16, [206, 156, 255]],
          ...[PATTERN.light, 0.05],
        ]);
        return [from, to];
      });
  /** The two halves of one with its point there. */
  const arrow = (a: number) =>
    [-0.45, 0.45].map((b) => [
      [expect.closeTo(a + 0.32, 2), b, 0.06],
      [expect.closeTo(a, 2), 0, 0.06],
    ]);
  expect(points(0)).toEqual([...arrow(2.6), ...arrow(1.85)]);
  expect(points(1)).toEqual([...arrow(2.075), ...arrow(1.325)]);
  expect(points(10 / 7)).toEqual(points(0));
});

test("the same hatch is beside the front door of its own safehouse, on the side where that is", () => {
  const doors = [door(HALL, 0, 0), door(BOATS, 50, 0)];
  expect(places(inside(HALL, doors))).toEqual([at(107.98, 191.36, 0.6, -0.8)]);
  expect(places(inside(BOATS, doors))).toEqual([at(691.484, -65.088, -0.28, 0.96)]);
});

test("there is none in a safehouse without one, in another shop, outside, or while the roof is still on", () => {
  for (const unit of BOTH) {
    const other = unit === HALL ? BOATS : HALL;
    expect(inside(unit, [door(other, 0, 0)]).calls).toEqual([]);
    expect(inside(unit, [door(unit, 0, 0)], 0).calls).toEqual([]);
    expect(inside(unit, [door(unit, 0, 0)], 0.01).calls).not.toEqual([]);
  }
  const { mall: _, ...shop } = HALL;
  expect(inside(shop, [door(shop, 0, 0)]).calls).toEqual([]);
  expect(inside(null, [door(HALL, 0, 0)]).calls).toEqual([]);
});

test("a frame of light, the dark below it and a ladder, and inside that is a bit higher", () => {
  const boxes = (s: Calls) =>
    s.calls.filter((c) => c.startsWith("box ")).map((c) => JSON.parse(c.slice(4)));
  const [out, within] = [street([door(HALL, 10, 20)]).solids, inside(HALL, [door(HALL, 0, 0)])];
  const PURPLE = [206, 156, 255];
  const light = boxes(out)[2][4];
  expect(boxes(out)).toEqual([
    [
      [-0.92, 0.92],
      [-0.92, 0.92],
      [0.02, 0.05],
      [122, 126, 140],
    ],
    [
      [-0.72, 0.72],
      [-0.72, 0.72],
      [0.05, 0.06],
      [20, 16, 28],
    ],
    ...[-1, 1].flatMap((s) => {
      const side = s < 0 ? [-0.92, -0.72] : [0.72, 0.92];
      const rail = s < 0 ? [-0.38, -0.3] : [0.3, 0.38];
      return [
        [[-0.92, 0.92], side, [0.05, 0.11], PURPLE, light],
        [side, [-0.72, 0.72], [0.05, 0.11], PURPLE, light],
        [[-0.72, 0.72], rail, [0.06, 0.09], [214, 196, 236]],
      ];
    }),
    ...[-0.48, -0.16, 0.16, 0.48].map((a) => [
      ...[
        [expect.closeTo(a - 0.05, 3), expect.closeTo(a + 0.05, 3)],
        [-0.34, 0.34],
      ],
      ...[
        [0.06, 0.08],
        [214, 196, 236],
      ],
    ]),
  ]);
  const higher = ([a, b, z, ...rest]: [unknown, unknown, [number, number], ...unknown[]]) => [
    ...[a, b, z.map((v) => expect.closeTo(v + 0.03, 3))],
    ...rest,
  ];
  expect(boxes(within)).toEqual(boxes(out).map(higher));
});
