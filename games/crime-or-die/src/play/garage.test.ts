/** The garage of the safehouses: what can be bought, when a car goes out, and what a wreck costs (rows 104, 130 and 400). */
import { describe, expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { BAYS, inBay } from "../shops/den";
import {
  badgeOf,
  costOf,
  type Deal,
  dealsAt,
  dealt,
  evening,
  type Garage,
  goodsAt,
  left,
  leftBehind,
  lost,
  morning,
  noGarage,
  PLACES,
  placeOf,
  readGarage,
  STOCK,
} from "./garage";

const RED: Rgb = [200, 30, 30];
const VAN = STOCK.findIndex((s) => s.name === "packhorse");
const buy = (stock: number): Deal => ({ what: "buy", stock });
const [OUT, MEND] = [
  { what: "out", stock: 0 },
  { what: "mend", stock: 0 },
] as const;
const must = (g: Garage | null): Garage => {
  if (!g) throw new Error("no deal");
  return g;
};

describe("the garage", () => {
  test("sells cars that exist and fit, the cheapest first", () => {
    const prices = STOCK.map((s) => s.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    for (const { name, label } of STOCK) {
      const v = vehicleOf(name);
      expect(v.label).toBe(label);
      for (let k = 0; k < PLACES; k++) {
        const [r, bay] = [inBay(k, v), BAYS[k] as (typeof BAYS)[number]];
        expect(r.a0, name).toBeGreaterThan(bay.a0);
        expect(r.b1, name).toBeLessThan(bay.b1);
      }
    }
  });

  test("a car bought at night stands there until the morning, and one bought by day goes out at once", () => {
    const night = must(dealt(noGarage(), 1, buy(VAN), false, RED));
    expect(night).toEqual([null, { name: "packhorse", colour: RED, stands: "in" }, null]);
    expect(dealsAt(night, 1, false)).toEqual([]);
    expect(goodsAt(night, 1, false)).toMatchObject([{ name: "Packhorse", theirs: true }]);
    expect(morning(night)[1]?.stands).toBe("out");
    const day = must(dealt(noGarage(), 0, buy(0), true, RED));
    expect(day[0]).toMatchObject({ name: "gravelgrin", stands: "out" });
    // A place that is taken sells nothing.
    expect(dealt(day, 0, buy(1), true, RED)).toBeNull();
    expect(dealt(day, 7, buy(1), true, RED)).toBeNull();
  });

  test("a wreck stays in until somebody pays, always the same amount", () => {
    const out = morning(must(dealt(noGarage(), 2, buy(VAN), false, RED)));
    const wreck = lost(out, 2);
    expect(wreck[2]?.stands).toBe("wreck");
    // Neither the evening nor the morning makes it better.
    expect(morning(evening(wreck))).toEqual(wreck);
    expect(dealsAt(wreck, 2, true)).toEqual([MEND]);
    expect(costOf(wreck, 2, MEND)).toBe(600);
    expect(must(dealt(wreck, 2, MEND, false, RED))[2]).toMatchObject({ stands: "in", colour: RED });
    expect(must(dealt(wreck, 2, MEND, true, RED))[2]?.stands).toBe("out");
    expect(dealt(wreck, 2, OUT, true, RED)).toBeNull();
    // What stands inside cannot be lost.
    expect(lost(evening(out), 2)[2]?.stands).toBe("in");
  });

  test("what is left at the other end of the city is on the map, and comes in for the night", () => {
    const out = morning(must(dealt(noGarage(), 0, buy(VAN), false, RED)));
    expect(leftBehind(out)).toEqual([]);
    const there = left(out, 0, 1200.4, -80.6);
    expect(leftBehind(there)).toEqual([{ place: 0, name: "Your Packhorse", x: 1200, y: -81 }]);
    expect(evening(there)[0]).toEqual({ name: "packhorse", colour: RED, stands: "in" });
    // By day it can go out again from there, when who roams free took it to another city.
    expect(dealsAt(evening(there), 0, true)).toEqual([OUT]);
  });

  test("its cars have a badge that nothing else has", () => {
    expect([0, 1, 2].map((k) => placeOf(badgeOf(k)))).toEqual([0, 1, 2]);
    for (const other of ["", "b:12", "own:3", "own:", "own:1:2", "car:4:5"]) {
      expect(placeOf(other), other).toBe(-1);
    }
  });

  test("a save knows it, an older one has none, and nonsense does not open", () => {
    const own = morning(must(dealt(noGarage(), 1, buy(VAN), false, RED)));
    expect(readGarage(JSON.parse(JSON.stringify(own)))).toEqual(own);
    expect(readGarage(undefined)).toEqual(noGarage());
    // One that is not for sale any more.
    const gone = [{ name: "hovercraft", colour: RED, stands: "in" }];
    expect(readGarage(gone)).toEqual(noGarage());
    for (const bad of [
      "cars",
      [3],
      [{ name: "packhorse", colour: RED, stands: "sold" }],
      [{ name: "packhorse", colour: [1, 2], stands: "in" }],
      [{ name: "packhorse", colour: [1, 2, 999], stands: "in" }],
    ]) {
      expect(() => readGarage(bad), JSON.stringify(bad)).toThrow();
    }
  });
});
