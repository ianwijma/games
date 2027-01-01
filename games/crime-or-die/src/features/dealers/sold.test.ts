/**
 * A car or a load that is sold, on the town alone: who gets out first, and what becomes of it. The players and the buyers are made by hand, so
 * everything stands right before or right behind the point where it begins to count. On a guest's page: `page.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Look } from "../../people/look";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Pad } from "../../play/pads";
import { PLAIN, testSpot } from "../../play/testspot";
import { sameStreet } from "../../play/teststreet";
import type { Deal } from "./rules";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const NOW = 1000;
const street = sameStreet(city, HERE);

/** The first call of each of these came after that of the one before it. */
function inOrder(...spies: { mock: { invocationCallOrder: number[] } }[]) {
  const order = spies.map(({ mock }) => mock.invocationCallOrder[0] ?? Number.NaN);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(Number.NaN);
}

/** Two who play, in other places. The town only writes down what it pays and shows. */
function start() {
  const { town, police } = street();
  Object.assign(town, { now: NOW, friendlyFire: true, shared: null });
  town.systems.dealers.deals.length = 0;
  town.systems.dealers.sold.clear();
  town.stands.taken.clear();
  const player = (dx: number, dy: number, more: object = {}) =>
    ({
      hero: { x: HERE.x + dx, y: HERE.y + dy, h: 0, car: null, rides: null },
      ...{ shake: 0, holds: () => false, ...more },
    }) as unknown as Guest;
  const [ann, bob] = [player(1, 2), player(30, 40)];
  town.guests.splice(0, town.guests.length, ann, bob);
  const harms = vi.spyOn(town, "harms").mockImplementation(() => {});
  const fells = vi.spyOn(town, "fells").mockImplementation(() => {});
  const scene = vi.spyOn(town.systems.casinos, "scene").mockImplementation(() => {});
  const make = (name = "merrow", more: Partial<Loose> = {}): Loose =>
    Object.assign(town.free(vehicleOf(name), [200, 60, 50], 0.5, HERE.x, HERE.y, 0), {
      ...{ driven: false, aboard: [], damage: 0 },
      ...more,
    });
  return { town, police, player, ann, bob, harms, fells, scene, make };
}

// --- Who buys what they stole ---

const padOf = (what: Pad["what"], x = HERE.x, y = HERE.y) =>
  ({ ...{ what, name: "", slogan: "", x, y, dx: 0, dy: -1 }, crane: null }) as Pad;

/** So many people in a car. When nobody gets out it says so, or whoever waits for that waits forever. */
function crowd(count: number): Look[] {
  let [left, asked] = [count, 0];
  const list = {
    get length() {
      if (++asked > 50) throw new Error("Nobody gets out");
      return left;
    },
    shift: () => void left--,
  };
  return list as unknown as Look[];
}
/** The next one gets out. */
const oneOut = (car: Loose) => {
  car.aboard.shift();
  return null;
};

test("a car is sold: everybody gets out of it first, and it brings what they said before", () => {
  const { town, make, player } = start();
  const [car, other] = [make("merrow", { aboard: crowd(2) }), make()];
  const [one, two, three] = [player(0, 0), player(0, 0), player(0, 0)];
  town.guests.push(one, two, three);
  [one.hero.rides, two.hero.rides, three.hero.rides] = [car, other, car];
  const pad = padOf("chop");
  let price = 300.4;
  const offer = vi.spyOn(town.systems.dealers, "offer").mockImplementation(() => ({ price }));
  const letOut = vi.spyOn(town, "letOut").mockImplementation(oneOut);
  const putOut = vi.spyOn(town, "putOut");
  const begins = vi.spyOn(town.systems.dealers, "start").mockImplementation(() => {
    price = 1;
  });
  expect(town.systems.dealers.sell(car, pad)).toBe(300.4);
  expect(offer.mock.calls).toEqual([[pad, car]]);
  expect(letOut.mock.calls.map(([c, danger]) => [c === car, danger])).toEqual([
    [true, true],
    [true, true],
  ]);
  expect([one, two, three].map((g) => g.hero.rides)).toEqual([null, other, null]);
  expect(putOut.mock.calls.map(([c]) => c === car)).toEqual([true]);
  expect(begins.mock.calls.map(([p, c]) => [p === pad, c === car])).toEqual([[true, true]]);
  inOrder(offer, letOut, putOut, begins);
});

test("they do not want it, or are busy with another one: then nobody gets out", () => {
  const { town, make } = start();
  const car = make("merrow", { aboard: crowd(1) });
  const pad = padOf("chop");
  const offer = vi.spyOn(town.systems.dealers, "offer").mockReturnValue({ no: "Too dented" });
  const spies = [
    vi.spyOn(town, "letOut").mockImplementation(oneOut),
    vi.spyOn(town, "putOut"),
    vi.spyOn(town.systems.dealers, "start"),
  ];
  expect(town.systems.dealers.sell(car, pad)).toBe(null);
  offer.mockReturnValue({ price: 5 });
  const busy = vi.spyOn(town.systems.dealers, "on").mockReturnValue({} as Deal);
  expect(town.systems.dealers.sell(car, pad)).toBe(null);
  expect(busy.mock.calls).toEqual([[pad]]);
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});

test("two of the same car in one step: the second brings less, and not on the same mat", () => {
  const { town, make } = start();
  const [one, two] = [make(), make()];
  const [pad, other] = [padOf("press"), padOf("press")];
  expect([
    town.systems.dealers.sell(one, pad),
    town.systems.dealers.sell(two, pad),
    town.systems.dealers.sell(two, other),
  ]).toEqual([90, null, 70]);
  expect(town.systems.dealers.deals.map((d) => [d.pad === pad, d.car === one])).toEqual([
    [true, true],
    [false, false],
  ]);
});

test("what is on a truck is sold, to the cent, and they keep the truck", () => {
  const { town, make } = start();
  const [car, pad] = [make("flatbed", { load: 3 }), padOf("loads")];
  const asks = vi.spyOn(town.systems.dealers, "loadOf").mockReturnValue(null);
  expect([town.systems.dealers.unloads(car, pad), car.load]).toEqual([null, 3]);
  asks.mockReturnValue(300.4);
  expect([town.systems.dealers.unloads(car, pad), car.load]).toEqual([300.4, 0]);
  expect(asks.mock.calls).toEqual([
    [pad, car],
    [pad, car],
  ]);
  expect(town.loose).toContain(car);
});

test("what is done is gone, and a press shakes who stands close to it", () => {
  const { town, make, player } = start();
  const [ship, one, shed, two] = [make(), make(), make(), make()];
  const near = padOf("press", 0, 0);
  const far = padOf("press", 1000, 1000);
  town.guests.length = 0;
  const at = (x: number, y: number) => {
    const g = player(0, 0);
    Object.assign(g.hero, { x, y });
    town.guests.push(g);
  };
  // Who is too far off stands before who is not. Two of them are right on the line.
  for (const [x, y] of [
    ...([[25, 0] as const, [24.9, 0] as const, [0, -25] as const, [0, -24.9] as const] as const),
    ...([[1010, 990] as const, [500, 500] as const] as const),
  ]) {
    at(x, y);
  }
  // The second one shook more than that already.
  Object.assign(town.guests[1] ?? {}, { shake: 1 });
  const done = [
    { car: ship, pad: padOf("export", 0, 0) },
    { car: one, pad: near },
    { car: shed, pad: padOf("loads", 500, 500) },
    { car: two, pad: far },
  ].map((d) => ({ ...d, t: 9, gap: 1 }));
  const step = vi.spyOn(town.systems.dealers, "goesOn").mockReturnValue(done);
  const remove = vi.spyOn(town, "remove");
  const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
  town.systems.dealers.step();
  expect(step.mock.calls).toEqual([[STEP]]);
  expect(remove.mock.calls.map(([car]) => car.id)).toEqual([ship.id, one.id, shed.id, two.id]);
  expect(town.loose).toEqual([]);
  expect(flash.mock.calls).toEqual([
    ["glass", 0, 0, 2],
    ["glass", 1000, 1000, 2],
  ]);
  expect(town.guests.map((g) => g.shake)).toEqual([0, 0.4, 0, 0.4, 0.4, 0]);
});
