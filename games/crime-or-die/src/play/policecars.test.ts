/** The list of what the police drive: that it holds together. What comes when, and what each car does, is in `policelists.test.ts`. */
import { expect, test } from "vitest";
import { FLEET } from "../drive/vehicles";
import { MOST_HEAT } from "./law";
import { nextCar, ofArmy, ofPolice, POLICE_CARS, policeCar, sideOf } from "./policecars";

const names = POLICE_CARS.map(({ name }) => name);

test("every one of them is a vehicle, and is there once", () => {
  const fleet = new Set(FLEET.map(({ name }) => name));
  expect(names.filter((name) => !fleet.has(name))).toEqual([]);
  expect(new Set(names).size).toBe(names.length);
});

test("whose it is: a boat is of the police too, and what has no name is of nobody", () => {
  const those = (is: (name: string) => boolean) =>
    FLEET.map(({ name }) => name)
      .filter(is)
      .sort();
  expect(those(ofArmy)).toEqual(["army-carrier", "army-tank"]);
  expect(those(ofPolice)).toEqual([
    ...["patrol", "patrol-boat", "patrol-fbi", "patrol-riot", "patrol-van"],
  ]);
  expect(those((name) => sideOf(name) === "fbi")).toEqual([
    ...["patrol-fbi", "patrol-riot", "patrol-van"],
  ]);
  for (const nothing of [undefined, "", "ambulance", "constructor"]) {
    expect([ofArmy(nothing), ofPolice(nothing), policeCar(nothing)]).toEqual([
      ...[false, false, undefined],
    ]);
  }
});

test("at no heat the list runs out, however many are there", () => {
  for (let heat = 1; heat <= MOST_HEAT; heat++) {
    const last = nextCar(heat, () => 1000);
    expect(policeCar(last)?.many?.(heat), `heat ${heat}`).toBe(Number.POSITIVE_INFINITY);
  }
});

test("every line that says how many comes at some heat, with somebody in it: below one without an end it never would", () => {
  const came = new Set<string>();
  for (let heat = 1; heat <= MOST_HEAT; heat++) {
    const own: Record<string, number> = {};
    for (let k = 0; k < 30; k++) {
      const name = nextCar(heat, (one) => own[one] ?? 0);
      own[name] = (own[name] ?? 0) + 1;
      came.add(name);
    }
  }
  const sent = POLICE_CARS.filter((c) => c.many !== undefined);
  expect(sent.map(({ name }) => name).filter((name) => !came.has(name))).toEqual([]);
  expect(sent.filter((c) => !c.crew?.length)).toEqual([]);
});
