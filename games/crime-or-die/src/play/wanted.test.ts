/** The cars that somebody wants today: which ones, what they pay, and that each of them pays only once (row 135). */
import { describe, expect, test } from "vitest";
import { Rng } from "../map/index";
import {
  MODELS,
  NOTHING_WANTED,
  paysFor,
  picksOf,
  readWanted,
  sellsOne,
  type Wanted,
  type WantedCar,
  whichOf,
  wishFor,
  wishOf,
} from "./wanted";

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
