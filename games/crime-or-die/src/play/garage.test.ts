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
  floats,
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
        const [r, bay] = [inBay({}, k, v), BAYS[k] as (typeof BAYS)[number]];
        expect(r.a0, name).toBeGreaterThan(bay.a0);
        expect(r.b1, name).toBeLessThan(bay.b1);
      }
    }
  });

  test("a car bought at night stands there until the morning, and one bought by day goes out at once", () => {
    const night = must(dealt(noGarage(), 1, buy(VAN), false, RED));
    const van = { name: "packhorse", colour: RED, stands: "in", paid: 3000 };
    expect(night).toEqual([null, van, null]);
    expect(goodsAt(night, 1, false)).toMatchObject([
      ...[{ name: "Nitro" }, { name: "Tyres" }, { name: "Give it back", gives: 3000 }],
      { name: "Packhorse", theirs: true },
    ]);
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
    expect(dealsAt(evening(there), 0, true)[0]).toEqual(OUT);
  });

  test("nitro and tyres get better one step at a time, and stay with that car whatever happens to it", () => {
    const part = (what: "nitro" | "tyres", stock: number): Deal => ({ what, stock });
    let own = morning(must(dealt(noGarage(), 0, buy(VAN), false, RED)));
    // Also for one that is out in the city, and it stays where it is.
    own = left(own, 0, 40, 50);
    expect(costOf(own, 0, part("nitro", 1))).toBe(1500);
    own = must(dealt(own, 0, part("nitro", 1), true, RED));
    expect(own[0]).toMatchObject({ stands: "out", at: [40, 50], tune: { nitro: 1, tyres: 0 } });
    // Two friends tap at the same moment: the second one asked for a step that is not there any more.
    expect(dealt(own, 0, part("nitro", 1), true, RED)).toBeNull();
    expect(dealt(own, 0, part("nitro", 3), true, RED)).toBeNull();
    for (const step of [2, 3]) own = must(dealt(own, 0, part("nitro", step), true, RED));
    own = must(dealt(own, 0, part("tyres", 1), true, RED));
    expect(dealt(own, 0, part("nitro", 4), true, RED)).toBeNull();
    expect(goodsAt(own, 0, true)).toMatchObject([
      { name: "Nitro", steps: 3, theirs: true, price: 0 },
      { name: "Tyres", steps: 1, price: 3000 },
      { name: "Packhorse", theirs: true },
    ]);
    const tune = { nitro: 3, tyres: 1 };
    const wreck = lost(own, 0);
    expect(dealsAt(wreck, 0, true)).toEqual([MEND]);
    expect(must(dealt(wreck, 0, MEND, false, RED))[0]).toMatchObject({ stands: "in", tune });
    expect(morning(evening(own))[0]).toMatchObject({ stands: "out", tune });
    expect(readGarage(JSON.parse(JSON.stringify(own)))[0]).toMatchObject({ tune });
    expect(() => readGarage([{ ...own[0], tune: { nitro: 9 } }])).toThrow();
    // An empty place has nothing to build into.
    expect(dealt(own, 1, part("nitro", 1), true, RED)).toBeNull();
  });

  test("what was bought this night they can give back until the morning, with all that was built into it (row 135)", () => {
    const BACK: Deal = { what: "back", stock: 0 };
    let own = must(dealt(noGarage(), 1, buy(VAN), false, RED));
    expect(dealsAt(own, 1, false)).toContainEqual(BACK);
    expect(costOf(own, 1, BACK)).toBe(-3000);
    own = must(dealt(own, 1, { what: "nitro", stock: 1 }, false, RED));
    expect(costOf(own, 1, BACK)).toBe(-4500);
    const line = goodsAt(own, 1, false)[dealsAt(own, 1, false).findIndex((d) => d.what === "back")];
    expect(line).toMatchObject({ name: "Give it back", price: 0, gives: 4500 });
    // A save of this night still knows it.
    expect(readGarage(JSON.parse(JSON.stringify(own)))).toEqual(own);
    expect(must(dealt(own, 1, BACK, false, RED))).toEqual(noGarage());
    // In the morning it is theirs, and in the next evening it still is.
    for (const later of [morning(own), evening(morning(own))]) {
      expect(dealsAt(later, 1, false)).not.toContainEqual(BACK);
      expect(dealt(later, 1, BACK, false, RED)).toBeNull();
    }
    // By day it goes out at once, so nobody takes it back.
    const day = must(dealt(noGarage(), 1, buy(VAN), true, RED));
    expect(dealt(day, 1, BACK, true, RED)).toBeNull();
    expect(dealt(evening(day), 1, BACK, false, RED)).toBeNull();
  });

  test("a boat waits at a pier, and nothing can be built into it", () => {
    const BOAT = STOCK.findIndex((s) => floats(s.name));
    expect(STOCK.filter((s) => floats(s.name)).map((s) => s.name)).toEqual(["splashback"]);
    const night = must(dealt(noGarage(), 0, buy(BOAT), false, RED));
    expect(dealsAt(night, 0, false).map((d) => d.what)).toEqual(["back"]);
    const own = goodsAt(night, 0, false)[1];
    expect(own).toMatchObject({ name: "Splashback", theirs: true });
    expect(own?.tells).toMatch(/pier in the morning/);
    expect(dealsAt(evening(morning(night)), 0, true)).toEqual([OUT]);
    expect(goodsAt(night, 0, true)[0]?.tells).toMatch(/closest pier/);
    expect(dealt(night, 0, { what: "nitro", stock: 1 }, true, RED)).toBeNull();
    // Sunk, it costs a fifth of its price, as every other one.
    expect(costOf(lost(morning(night), 0), 0, MEND)).toBe(800);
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
