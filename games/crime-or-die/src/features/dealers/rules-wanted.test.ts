/** The cars that somebody wants today: which ones, what they pay, and that each of them pays only once (row 135). */
import { describe, expect, test } from "vitest";
import { Rng } from "../../map/num";
import { MODELS } from "../../play/models";
import { whichOf, wishOf } from "../../play/wished";
import { NOTHING_WANTED, paysFor, picksOf, readWanted, sellsOne, wishFor } from "./rules-wanted";
import type { Wanted, WantedCar } from "./types";

const dice = (seed: number) => {
  const rng = new Rng(seed, 1);
  return () => rng.next();
};
const car = (name: string, price: number): WantedCar => ({
  ...{ name, colour: [200, 30, 30], price, x: 10, y: 20, area: "Cobble Docks", sold: false },
});
const LIST: Wanted = { nr: 2, cars: [car("skarn", 2000), car("pipkin", 1500)] };

describe("the list", () => {
  test("has three to five different models, and at least one for every island", () => {
    for (let seed = 0; seed < 60; seed++) {
      for (const islands of [1, 2, 3, 4, 5, 7]) {
        const list = picksOf(islands, dice(seed));
        expect(list.length).toBe(Math.min(5, Math.max(3, islands)));
        expect(new Set(list.map((c) => c.name)).size).toBe(list.length);
        const reached = new Set(list.map((c) => c.island)).size;
        expect(reached).toBe(Math.min(islands, list.length));
        for (const { price } of list) {
          expect(price).toBeGreaterThanOrEqual(1500);
          expect(price).toBeLessThanOrEqual(3000);
          expect(price % 50).toBe(0);
        }
      }
    }
  });

  test("is another one nearly every day, with something cheap and something expensive on it", () => {
    const days = Array.from({ length: 40 }, (_, k) => picksOf(3, dice(k)));
    expect(new Set(days.map((l) => l.map((c) => c.name).join())).size).toBeGreaterThan(30);
    for (const list of days) {
      const worth = list.map((c) => MODELS.find((v) => v.name === c.name)?.worth);
      expect(new Set(worth)).toEqual(new Set(["low", "mid", "high"]));
    }
  });

  test("throws two dice for each of them: which one of its kind, and then what it pays", () => {
    /** What comes of these dice, and how often they were thrown. The last one stays on the table. */
    const made = (islands: number, ...sides: number[]) => {
      let n = 0;
      const list = picksOf(islands, () => sides[Math.min(n++, sides.length - 1)] as number);
      return { all: list.map((c) => `${c.name} ${c.price} ${c.island}`), n };
    };
    // Cheap, in the middle, expensive, and then whatever is left.
    const first = ["pipkin 1500 0", "nubbin 2000 1", "zephrel 2600 2", "tamsin 1500 3"];
    expect(made(4, 0)).toEqual({ all: first, n: 8 });
    expect(made(9, 0)).toEqual({ all: [...first, "merrow 1500 4"], n: 10 });
    // The dice never throw a whole one.
    const last = ["mudlark 1900 0", "mulligan 2500 1", "tinrod 3000 0", "marquessa 3000 1"];
    expect(made(2, 0.9999)).toEqual({ all: [...last.slice(0, 2), "tinrod 3000 0"], n: 6 });
    expect(made(4, 0.9999).all.map((line) => line.slice(0, -2))).toEqual(
      last.map((line) => line.slice(0, -2)),
    );
    // Halfway, to the nearest fifty. Without an island with streets it is on the first one.
    expect(made(0, 0, 0.5)).toMatchObject({ n: 6 });
    expect(made(0, 0, 0.5).all.map((line) => line.split(" ").slice(1).join(" "))).toEqual([
      ...["1700 0", "2250 0", "2800 0"],
    ]);
    expect(made(1, 0, 0.06).all[0]).toBe("pipkin 1500 0");
    expect(made(1, 0, 0.07).all[0]).toBe("pipkin 1550 0");
  });

  test("nobody asks for a taxi, a lorry, a bus or a car of the police", () => {
    const families = new Set(MODELS.map((v) => v.family));
    for (const no of ["taxi", "truck", "lorry", "coach", "emergency", "van", "bike", "boat"]) {
      expect(families.has(no as never), no).toBe(false);
    }
    expect(MODELS.length).toBeGreaterThan(12);
  });
});

describe("what they pay", () => {
  test("goes down with every dent", () => {
    const [skarn] = LIST.cars as [WantedCar];
    expect([0, 10, 45].map((d) => paysFor(skarn, d))).toEqual([2000, 1800, 1100]);
  });

  test("they pay once for every model", () => {
    expect(wishFor(LIST, "skarn")?.price).toBe(2000);
    expect(wishFor(LIST, "merrow")).toBeUndefined();
    const after = sellsOne(LIST, "skarn");
    expect(wishFor(after, "skarn")).toBeUndefined();
    expect(wishFor(after, "pipkin")?.price).toBe(1500);
    expect(sellsOne(after, "skarn")).toEqual(after);
    // With two of a model in a list, as no list of the game has them, the next one is the one that is left.
    const two = { nr: 2, cars: [{ ...car("skarn", 2000), sold: true }, car("skarn", 1900)] };
    expect(wishFor(two, "skarn")?.price).toBe(1900);
    expect(sellsOne(two, "skarn").cars.map((c) => c.sold)).toEqual([true, true]);
  });
});

test("the parked ones have a badge that nothing else has", () => {
  expect([0, 3, 4].map((k) => whichOf(wishOf(k)))).toEqual([0, 3, 4]);
  for (const other of ["", "own:1", "b:4", "wanted:", "wanted:12"]) expect(whichOf(other)).toBe(-1);
});

test("a save knows the list, an older one has none, and nonsense does not open", () => {
  expect(readWanted(JSON.parse(JSON.stringify(LIST)))).toEqual(LIST);
  expect(readWanted(undefined)).toEqual(NOTHING_WANTED);
  // A model that is not there any more: then there is a new list.
  expect(readWanted({ nr: 2, cars: [car("hovercraft", 100)] })).toEqual(NOTHING_WANTED);
  for (const bad of [
    null,
    { nr: -1, cars: [] },
    { nr: 1 },
    { nr: 1, cars: [{ ...car("skarn", 5), sold: "no" }] },
    { nr: 1, cars: [{ ...car("skarn", -5) }] },
    { nr: 1, cars: [{ ...car("skarn", 5), x: 1e300 }] },
  ]) {
    expect(() => readWanted(bad), JSON.stringify(bad)).toThrow();
  }
});

test("of a save every field of every car is looked at, up to where it can be", () => {
  const reads =
    (...cars: unknown[]) =>
    () =>
      readWanted({ nr: 1, cars });
  const skarn = car("skarn", 2000);
  expect(readWanted({ nr: 0, cars: [] })).toEqual({ nr: 0, cars: [] });
  for (const nr of [1.5, "1", undefined]) expect(() => readWanted({ nr, cars: [] })).toThrow();
  const many = (n: number) => Array.from({ length: n }, () => skarn);
  expect(readWanted({ nr: 1, cars: many(20) }).cars).toHaveLength(20);
  expect(reads(...many(21))).toThrow();
  for (const more of [
    { name: 5 },
    { area: null },
    { area: ["Cobble Docks"] },
    { sold: 1 },
    { price: "2000" },
    { price: 100_000 },
    { x: Number.NaN },
    { x: -100_000 },
    { y: 100_000 },
    { y: null },
    { colour: [1, 2] },
    { colour: [1, 2, 3, 4] },
    { colour: [1, "2", 3] },
    { colour: "red" },
  ]) {
    // Also when it is the second one.
    expect(reads(skarn, { ...skarn, ...more }), JSON.stringify(more)).toThrow();
  }
  expect(reads(null)).toThrow();
  const edge = { ...skarn, price: 0, x: -99_999, y: 99_999 };
  expect(readWanted({ nr: 1, cars: [edge] }).cars).toEqual([edge]);
  // A name that is too long is cut, and what nobody knows is left out.
  const [odd] = readWanted({ nr: 1, cars: [{ ...skarn, area: "x".repeat(61), by: "me" }] }).cars;
  expect(odd).toEqual({ ...skarn, area: "x".repeat(60) });
  // One that is not there any more, behind one that is.
  expect(readWanted({ nr: 2, cars: [skarn, car("hovercraft", 100)] })).toEqual(NOTHING_WANTED);
});
