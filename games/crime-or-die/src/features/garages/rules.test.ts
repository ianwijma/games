/** The garage of the safehouses: what can be bought, when a car goes out, and what a wreck costs (rows 104, 130 and 400). */
import { describe, expect, test } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import {
  badgeOf,
  costOf,
  type Deal,
  dealsAt,
  floats,
  type Garage,
  goodsAt,
  leftBehind,
  noGarage,
  type Owned,
  PLACES,
  placeOf,
  STOCK,
  type Stands,
} from "../../play/garage";
import { BAYS, inBay } from "../../shops/den";
import { dealt, evening, left, lost, morning, readGarage } from "./rules";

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

const BLUE: Rgb = [30, 40, 220];
const TUNE = { nitro: 1, tyres: 2 };
/** A car and a boat of the team, each with something else about it. */
const thrumm = (stands: Stands, more: Partial<Owned> = {}): Owned => ({
  ...{ name: "thrumm", colour: RED, stands },
  ...more,
});
const boat = (stands: Stands, more: Partial<Owned> = {}): Owned => ({
  ...{ name: "splashback", colour: BLUE, stands },
  ...more,
});
const NITRO = (stock: number): Deal => ({ what: "nitro", stock });
const TYRES = (stock: number): Deal => ({ what: "tyres", stock });
const BACK: Deal = { what: "back", stock: 0 };

describe("what stands on the line at a place", () => {
  /** Name, price, what it says, and what else there is to it. */
  const lines = (garage: Garage, place: number, day: boolean) =>
    goodsAt(garage, place, day).map(({ name, price, tells, does, steps, gives, theirs }) =>
      [
        `${name}: ${price}, ${does}. ${tells}`,
        steps !== undefined && `step ${steps}`,
        gives !== undefined && `gives ${gives}`,
        theirs && "theirs",
      ]
        .filter(Boolean)
        .join(" | "),
    );

  test("an empty one sells seven things, by day and at night", () => {
    const all = [
      "Gravelgrin: 1200, garage. A bike. Fits through any gap",
      "Mulligan: 2500, garage. A pickup. Hard to stop",
      "Packhorse: 3000, garage. A van, with room for loot",
      "Splashback: 4000, garage. A fast boat, at a pier",
      "Thrumm: 9000, garage. A muscle car. Loud and fast",
      "Fulmine Nove: 25000, garage. The fastest there is",
      "Tank: 60000, garage. Slow, with a cannon. Hard to stop",
    ];
    const garage = [thrumm("in"), null, boat("in")];
    expect(lines(garage, 1, true)).toEqual(all);
    expect(lines(garage, 1, false)).toEqual(all);
    // There is no fourth one.
    expect([lines(garage, 3, true), dealsAt(garage, 3, false)]).toEqual([[], []]);
  });

  test("a car and a boat that stand inside, each with its own words", () => {
    const garage = [boat("in", { paid: 4000 }), null, thrumm("in", { tune: TUNE, paid: 14_500 })];
    const parts = [
      "Nitro: 4000, nitro. A burst of 1.8 seconds | step 1",
      "Tyres: 8000, tyres. +25% grip, spikes do nothing | step 2",
    ];
    expect(lines(garage, 2, true)).toEqual([
      "Thrumm: 0, garage. Take it out. It waits before the door",
      ...parts,
    ]);
    expect(lines(garage, 2, false)).toEqual([
      ...parts,
      "Give it back: 0, garage. All you paid for it. Only until the morning | gives 14500",
      "Thrumm: 0, garage. It waits outside in the morning | theirs",
    ]);
    expect(lines(garage, 0, true)).toEqual([
      "Splashback: 0, garage. Take it out. It waits at the closest pier",
    ]);
    expect(lines(garage, 0, false)).toEqual([
      "Give it back: 0, garage. All you paid for it. Only until the morning | gives 4000",
      "Splashback: 0, garage. It waits at the closest pier in the morning | theirs",
    ]);
  });

  test("one that is out, a wreck, and a tank that nothing fits in", () => {
    const tank: Owned = { name: "army-tank", colour: RED, stands: "out" };
    const garage = [thrumm("out", { tune: { nitro: 3, tyres: 0 } }), boat("wreck"), tank];
    expect(lines(garage, 0, true)).toEqual([
      "Nitro: 0, nitro. A burst of 2.6 seconds | step 3 | theirs",
      "Tyres: 1000, tyres. +8% grip | step 0",
      "Thrumm: 0, garage. It is out in the city | theirs",
    ]);
    for (const day of [true, false]) {
      expect(lines(garage, 1, day)).toEqual([
        "Repair the Splashback: 800, garage. A wreck. After this it is as good as new",
      ]);
      expect(lines(garage, 2, day)).toEqual(["Tank: 0, garage. It is out in the city | theirs"]);
    }
  });
});

describe("what it costs", () => {
  test("nothing, when there is nothing to pay for", () => {
    const garage = [thrumm("in"), null, null];
    // It goes out for nothing, and nobody gets money back for what was not bought this night.
    expect(costOf(garage, 0, OUT)).toBe(0);
    expect(Math.abs(costOf(garage, 0, BACK))).toBe(0);
    for (const deal of [OUT, MEND, BACK]) expect(Math.abs(costOf(garage, 1, deal))).toBe(0);
    expect(costOf(garage, 1, buy(STOCK.length))).toBe(0);
    expect(costOf(garage, 0, NITRO(4))).toBe(0);
  });

  test("a repair a fifth of its own price, in whole tens", () => {
    const wrecks = STOCK.map(({ name }): Owned => ({ name, colour: RED, stands: "wreck" }));
    expect(wrecks.map((_, k) => costOf(wrecks, k, MEND))).toEqual([
      ...[240, 500, 600, 800, 1800, 5000, 12_000],
    ]);
  });
});

describe("with two of them, only the one it is about changes", () => {
  const two = () => [thrumm("out", { at: [5, 6] }), boat("out", { at: [70, -8] }), thrumm("in")];

  test("a part, and the money for it only when it was bought this night", () => {
    const garage = [thrumm("in", { paid: 9000 }), thrumm("in", { tune: TUNE }), null];
    expect(dealt(garage, 0, NITRO(1), false, BLUE)).toStrictEqual([
      thrumm("in", { paid: 10_500, tune: { nitro: 1, tyres: 0 } }),
      ...[thrumm("in", { tune: TUNE }), null],
    ]);
    expect(dealt(garage, 1, TYRES(3), false, BLUE)).toStrictEqual([
      thrumm("in", { paid: 9000 }),
      ...[thrumm("in", { tune: { nitro: 1, tyres: 3 } }), null],
    ]);
  });

  test("one that is bought, goes out, is repaired or goes back", () => {
    const garage = [thrumm("in", { tune: TUNE, paid: 1 }), null, boat("wreck")];
    const [first, , last] = garage;
    expect(dealt(garage, 1, buy(VAN), true, BLUE)).toStrictEqual([
      ...[first, { name: "packhorse", colour: BLUE, stands: "out" }, last],
    ]);
    expect(dealt(garage, 1, buy(VAN), false, BLUE)).toStrictEqual([
      ...[first, { name: "packhorse", colour: BLUE, stands: "in", paid: 3000 }, last],
    ]);
    // It keeps its own colour, and nobody can give it back any more.
    expect(dealt(garage, 0, OUT, true, BLUE)).toStrictEqual([
      ...[thrumm("out", { tune: TUNE }), null, last],
    ]);
    expect(dealt(garage, 2, MEND, true, RED)).toStrictEqual([first, null, boat("out")]);
    expect(dealt(garage, 2, MEND, false, RED)).toStrictEqual([first, null, boat("in")]);
    expect(dealt(garage, 0, BACK, false, BLUE)).toStrictEqual([null, null, last]);
    expect(garage).toStrictEqual([...[thrumm("in", { tune: TUNE, paid: 1 }), null, boat("wreck")]]);
  });

  test("a wreck, and where somebody left one", () => {
    const [a, b, c] = two();
    expect(lost(two(), 1)).toStrictEqual([a, boat("wreck"), c]);
    expect(lost(two(), 0)).toStrictEqual([thrumm("wreck"), b, c]);
    expect(lost([null, a ?? null, null], 0)).toStrictEqual([null, a, null]);
    expect(left(two(), 1, 1.5, -2.4)).toStrictEqual([a, boat("out", { at: [2, -2] }), c]);
    expect(left([null, a ?? null, null], 0, 1, 2)).toStrictEqual([null, a, null]);
    expect(leftBehind(two())).toEqual([
      { place: 0, name: "Your Thrumm", x: 5, y: 6 },
      { place: 1, name: "Your Splashback", x: 70, y: -8 },
    ]);
    expect(leftBehind([null, thrumm("out"), boat("out", { at: [0, 0] })])).toEqual([
      { place: 2, name: "Your Splashback", x: 0, y: 0 },
    ]);
  });

  test("the evening and the morning are for all of them, but for a wreck and an empty place", () => {
    const garage = [thrumm("out", { at: [5, 6], tune: TUNE }), boat("wreck"), null];
    expect(evening(garage)).toStrictEqual([thrumm("in", { tune: TUNE }), boat("wreck"), null]);
    expect(morning([boat("in", { paid: 4000 }), null, thrumm("wreck")])).toStrictEqual([
      ...[boat("out"), null, thrumm("wreck")],
    ]);
  });
});

describe("a save, field by field", () => {
  const car = (more: object) => [null, { name: "thrumm", colour: RED, stands: "in", ...more }];

  test("gives back what was in it, for two of them", () => {
    const garage = [boat("out", { paid: 4000 }), null, thrumm("wreck", { tune: TUNE })];
    expect(readGarage(JSON.parse(JSON.stringify(garage)))).toStrictEqual(garage);
    // Where one was left it asks the town again.
    expect(readGarage([thrumm("out", { at: [5, 6] })])).toStrictEqual([thrumm("out"), null, null]);
    expect(readGarage([])).toStrictEqual(noGarage());
    // What does not exist any more takes only its own place along.
    expect(readGarage([{ ...boat("in"), name: "hovercraft" }, thrumm("in")])).toStrictEqual([
      ...[null, thrumm("in"), null],
    ]);
  });

  test("from a version with more places only the first three, and no more than twenty", () => {
    const many = (count: number) => Array.from({ length: count }, () => thrumm("in"));
    expect(readGarage(many(20))).toStrictEqual(many(3));
    expect(readGarage([null, null, null, "nonsense"])).toStrictEqual(noGarage());
    expect(() => readGarage(many(21))).toThrow("no garage");
  });

  test("opens one with a field and a part that this version does not know, and leaves those out", () => {
    const tune = { ...TUNE, brakes: 3 };
    expect(readGarage(car({ paint: "matt", tune }))).toStrictEqual([
      ...[null, thrumm("in", { tune: TUNE }), null],
    ]);
  });

  test("forgives what it does not know about the money", () => {
    const paid = (much: unknown) => readGarage(car({ paid: much }))[1];
    for (const fine of [0.5, 1, 999_999])
      expect(paid(fine)).toStrictEqual(thrumm("in", { paid: fine }));
    for (const odd of ["3000", null, 0, -1, 1e6, Number.NaN]) {
      expect(paid(odd), String(odd)).toStrictEqual(thrumm("in"));
    }
  });

  test("says what is wrong with one that has the wrong shape, also in the second place", () => {
    const wrong = (raw: unknown) => {
      try {
        readGarage(raw);
      } catch (error) {
        return (error as Error).message;
      }
      return "fine";
    };
    for (const raw of [null, 3, "cars", {}]) expect(wrong(raw)).toBe("no garage");
    for (const raw of [
      [null, 3],
      [null, "thrumm"],
      [null, undefined],
    ]) {
      expect(wrong(raw)).toBe("no car");
    }
    expect([wrong(car({ name: 3 })), wrong(car({ name: undefined }))]).toEqual([
      "no car",
      "no car",
    ]);
    expect([wrong(car({ stands: "sold" })), wrong(car({ stands: 0 }))]).toEqual([
      ...["no car", "no car"],
    ]);
    for (const colour of [undefined, "red", { length: 3 }, [1, 2], [1, 2, 3, 4]]) {
      expect(wrong(car({ colour })), JSON.stringify(colour)).toBe("no colour");
    }
    for (const one of ["3", -1, 255.5, 256, null]) {
      expect(wrong(car({ colour: [1, one, 3] })), String(one)).toBe("no colour");
    }
    expect(wrong(car({ colour: [0, 0.5, 255] }))).toBe("fine");
    for (const tune of [null, 3, "both"])
      expect(wrong(car({ tune })), String(tune)).toBe("no parts");
    for (const tune of [{ nitro: 4 }, { tyres: -1 }, { tyres: 0.5 }, { nitro: "1" }]) {
      expect(wrong(car({ tune })), JSON.stringify(tune)).toBe("no such step");
    }
  });
});
