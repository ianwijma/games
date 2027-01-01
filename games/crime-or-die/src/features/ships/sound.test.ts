/** The horn of a ship that burns: which ships sound it, when, and from how far. And its place between the other sounds. */
import { expect, test } from "vitest";
import { parked } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { hearFrom } from "../../sound/around";
import { honks, horns } from "../../sound/hums/horns";
import type { Keeps } from "../../sound/mixer";
import type { Humming } from "../../sound/part";
import { HUMS } from "../../sound/parts";
import { alarm } from "./sound";

const HERE = { x: 10, y: 20, indoors: true };
/** One that lies beside them, so many metres from its side. */
const ship = (far: number, more: object = {}) => ({
  ...{ ...parked(vehicleOf("debtor"), HERE.x + 30, HERE.y + far, 0), dice: 0.3, damage: 90 },
  ...{ fuse: 20, ...more },
});
/** All that sounds of these, so many seconds after they caught fire. */
function heard(seconds: number, ...loose: object[]) {
  const all = new Map<string, Keeps>([["horn:mate", {} as Keeps]]);
  const spills = { burnsFor: () => seconds };
  const world = { loose, town: { systems: { ships: { spills } } } };
  const idOf = (o: object) => `${loose.indexOf(o)}`;
  alarm().listen({ world, here: HERE, all, idOf } as unknown as Humming);
  return [...all].slice(1);
}

test("seven short blasts and a long one, and again after a second", () => {
  const isOn = (t: number) => heard(t, ship(40)).length === 1;
  const on: number[] = [];
  for (let k = -5; k < 200; k++) if (isOn(k / 10 + 0.05)) on.push(k);
  const round = (from: number) => [
    ...Array.from({ length: 7 }, (_, n) => Array.from({ length: 5 }, (_, k) => from + n * 9 + k)),
    Array.from({ length: 26 }, (_, k) => from + 63 + k),
  ];
  expect(on).toEqual([...round(0), ...round(99), ...round(198)].flat().filter((k) => k < 200));
});

test("as loud as its closest side, also through a wall, and from no further than 200 metres", () => {
  // It lies along them: of its middle they would be thirty metres further.
  const from = hearFrom(HERE, { x: HERE.x, y: HERE.y + 40 }, 200, 1, true);
  expect(heard(0.1, ship(40))).toEqual([
    ["horn:0", { ...from, name: "hornShip", rate: 0.9 + 0.3 * 0.2 }],
  ]);
  expect([heard(0.1, ship(199.9)).length, heard(0.1, ship(200.1)).length]).toEqual([1, 0]);
});

test("only of one that explodes in a moment, and of each of them", () => {
  const all = [
    ship(40, { damage: 44 }),
    ship(40),
    ship(40, { fuse: Number.POSITIVE_INFINITY }),
    ship(40, { damage: 100, fuse: -2 }),
    { ...ship(40), vehicle: vehicleOf("tax-haven") },
    ship(50),
  ];
  expect(heard(0.1, ...all).map(([name]) => name)).toEqual(["horn:1", "horn:5"]);
});

test("its line is right behind that of the horns of who plays, and before the cars behind them", () => {
  const at = HUMS.indexOf(horns);
  expect(HUMS.slice(at, at + 3)).toEqual([horns, alarm, honks]);
});
