/**
 * The ring round a car that somebody wants today, on paper: round which one, how big, and from how far somebody sees it. It goes through the
 * list of the drawers, so it stays as it is when that code moves.
 */
import { expect, test } from "vitest";
import { NAMED } from "../../draw/drawers";
import { PRICE } from "../../draw/minimap";
import type { Street } from "../../draw/part";
import type { Loose } from "../../play/loose";
import { wishOf } from "../../play/wished";

const LONG = 5;
/** One that somebody hid, twenty metres to the east of who plays. */
const carOf = (more: object = {}) =>
  ({
    ...{ from: wishOf(0), damage: 0, x: 120, y: 200, h: 0, vehicle: { name: "skarn", long: LONG } },
    ...more,
  }) as unknown as Loose;

/** What is drawn for who stands at (100, 200): `x y wide` of a ring, and `glow` with how bright it is. */
function drawn(
  loose: Loose[],
  { wanted = ["skarn"], dark = 0, clock = 0, driven = [] as Loose[] } = {},
) {
  const all: string[] = [];
  const life = {
    dark,
    solids: {
      at(x: number, y: number, dx: number, dy: number) {
        expect([dx, dy]).toEqual([1, 0]);
        let first = true;
        return {
          box(
            [a0, a1]: [number, number],
            [b0, b1]: [number, number],
            _z: unknown,
            colour: unknown,
          ) {
            expect(colour).toEqual(PRICE);
            // The first one of a ring is straight ahead: so far is it to its middle.
            if (first) {
              const far = Math.hypot((a0 + a1) / 2, (b0 + b1) / 2);
              const way = Math.atan2(b0 + b1, a0 + a1);
              all.push(`${x} ${y} ${far.toFixed(2)}${clock ? ` turned ${way.toFixed(2)}` : ""}`);
            }
            first = false;
          },
        };
      },
    },
    glow(x: number, y: number, r: number, colour: number[]) {
      expect(colour.slice(0, 3)).toEqual([...PRICE]);
      all.push(`glow ${x} ${y} ${r}: ${colour[3]}`);
    },
  };
  const town = { driverOf: (c: Loose) => (driven.includes(c) ? {} : null) };
  const world = {
    ...{ hero: { x: 100, y: 200 }, town, loose, wanted: wanted.map((name) => ({ name })) },
  };
  NAMED.wanted.street({ life, world, clock } as unknown as Street);
  return all;
}

test("it is as long as the car, and brighter in the dark", () => {
  expect(drawn([carOf()])).toEqual(["120 200 3.10", "glow 120 200 11: 50"]);
  expect(drawn([carOf()], { dark: 0.5 })[1]).toBe("glow 120 200 11: 80");
  expect(drawn([carOf()], { clock: 1 })[0]).toMatch(/^120 200 3\.12 turned 0\.16$/);
});

test("only round one that was hidden, that can still be sold, and that somebody still wants", () => {
  const all = [
    carOf({ x: 101, from: "" }),
    carOf({ x: 102, from: "own:0" }),
    carOf({ x: 103, damage: 60 }),
    carOf({ x: 104, vehicle: { name: "merrow", long: LONG } }),
    carOf({ x: 105, damage: 59.9 }),
    carOf({ x: 106, from: wishOf(2), vehicle: { name: "nubbin", long: LONG } }),
  ];
  const seen = (...wanted: string[]) =>
    drawn(all, { wanted }).flatMap((line) => (line.startsWith("glow") ? [] : line.split(" ")[0]));
  expect(seen("skarn")).toEqual(["105"]);
  expect(seen("nubbin", "skarn")).toEqual(["105", "106"]);
  expect(seen("pipkin")).toEqual([]);
  expect(seen()).toEqual([]);
});

test("not when somebody sits at the wheel, and the next one has one all the same", () => {
  const [taken, free] = [carOf({ x: 101 }), carOf({ x: 102 })];
  expect(drawn([taken, free], { driven: [taken] })).toHaveLength(2);
  expect(drawn([taken, free], { driven: [taken, free] })).toEqual([]);
});

test("from 34 metres: further away they have to know what it looks like", () => {
  const at = (x: number, y = 200) => drawn([carOf({ x, y })]).length > 0;
  expect([at(133.9), at(134.1), at(66.1), at(65.9)]).toEqual([true, false, true, false]);
  expect([at(100, 233.9), at(100, 234.1)]).toEqual([true, false]);
});
