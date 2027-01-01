/**
 * The cars of the team in the garage of a safehouse: where each of them stands, which way it looks, how a wreck looks, and who sees them at
 * all. It goes through the list of the drawers, so it stays as it is when that code moves.
 */
import { expect, test } from "vitest";
import { NAMED } from "../../draw/drawers";
import type { Street } from "../../draw/part";
import { Calls } from "../../draw/testcalls";
import { drawVehicle } from "../../draw/vehicles";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import type { Garage, Owned } from "../../play/garage";
import { BAYS } from "../../shops/den";

const [RED, BLUE]: [Rgb, Rgb] = [
  [200, 30, 30],
  [40, 60, 210],
];
const WRECKED: Rgb = [58, 54, 56];
const own = (name: string, colour: Rgb, stands: Owned["stands"]): Owned => ({
  name,
  colour,
  stands,
});

/** A safehouse at a slant, with its corner not at nought. The other way round it is built in a mirror. */
const denOf = (flip: boolean) => ({
  ...{ x: 100, y: -40, ux: 0.6, uy: -0.8 },
  mall: { den: { flip } },
});
type Den = ReturnType<typeof denOf>;
/** The middle of a place on the map, and which way the nose of a car points there. */
function spotOf(den: Den, place: number) {
  const bay = BAYS[place] as (typeof BAYS)[number];
  const middle = (bay.a0 + bay.a1) / 2;
  const a = den.mall.den.flip ? 38 - middle : middle;
  const b = (bay.b0 + bay.b1) / 2;
  const nose = den.mall.den.flip ? -1 : 1;
  const { x, y, ux, uy } = den;
  return [x + a * ux - b * uy, y + a * uy + b * ux, ux * nose, uy * nose] as const;
}

/** What is drawn in the shop, and that nothing is drawn on the street. */
function drawn(places: Garage | null, indoors: object) {
  const [inner, solids] = [new Calls(), new Calls()];
  const world = { town: { garage: places && { places, day: false } } };
  NAMED.kept.street({ life: { inner, solids }, world, indoors } as unknown as Street);
  expect(solids.calls).toEqual([]);
  return inner.calls;
}
const inside = (den: object, gone = 1) => ({ shop: { unit: den }, gone });

/** The same by hand: one vehicle at a place. */
function stands(s: Calls, den: Den, place: number, name: string, colour: Rgb, damage = 0) {
  const [x, y, dx, dy] = spotOf(den, place);
  const vehicle = vehicleOf(name);
  const up = vehicle.family === "boat" ? 0.3 : 0;
  s.at(x, y, dx, dy);
  if (up > 0) {
    const half = vehicle.wide / 2 + 0.25;
    s.box([-2.2, -1.8], [-half, half], [0, 0.3], [138, 100, 66]);
    s.box([1, 1.4], [-half, half], [0, 0.3], [138, 100, 66]);
  }
  drawVehicle(s.at(x, y, dx, dy, up), vehicle, { colour, dice: 0.4, damage });
}

test.each([false, true])(
  "each stands at its own place, in its own colour (mirrored: %s)",
  (flip) => {
    const den = denOf(flip);
    const s = new Calls();
    stands(s, den, 0, "packhorse", RED);
    // A boat on two beams, and a wreck that is black whatever it was before.
    stands(s, den, 1, "splashback", BLUE);
    stands(s, den, 2, "thrumm", WRECKED, 100);
    const places = [
      own("packhorse", RED, "in"),
      own("splashback", BLUE, "in"),
      own("thrumm", RED, "wreck"),
    ];
    expect(drawn(places, inside(den))).toEqual(s.calls);
    // The other way round. A van shows its colour as a wreck too, and a Thrumm shows when it is none.
    const other = new Calls();
    stands(other, den, 0, "packhorse", WRECKED, 100);
    stands(other, den, 2, "thrumm", RED);
    expect(
      drawn([own("packhorse", RED, "wreck"), null, own("thrumm", RED, "in")], inside(den)),
    ).toEqual(other.calls);
  },
);

test("an empty place and one whose car is out in the city stay empty, and the next one does not move up", () => {
  const den = denOf(false);
  const s = new Calls();
  stands(s, den, 2, "gravelgrin", BLUE);
  expect(
    drawn([null, own("thrumm", RED, "out"), own("gravelgrin", BLUE, "in")], inside(den)),
  ).toEqual(s.calls);
  expect(drawn([null, null, null], inside(den))).toEqual([]);
});

test("they are only there in a safehouse, as soon as its roof begins to go, and in a game with a garage", () => {
  const places = [own("thrumm", RED, "in"), null, null];
  const den = denOf(false);
  expect(drawn(places, inside(den, 0.01)).length).toBeGreaterThan(0);
  expect(drawn(places, inside(den, 0))).toEqual([]);
  expect(drawn(places, { shop: null, gone: 1 })).toEqual([]);
  expect(drawn(places, inside({ ...den, mall: {} }))).toEqual([]);
  expect(drawn(places, inside({ ...den, mall: undefined }))).toEqual([]);
  expect(drawn(null, inside(den))).toEqual([]);
});
