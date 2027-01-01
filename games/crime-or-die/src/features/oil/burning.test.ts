/** What burning oil does to all that is in it: boats, people, wooden piers, and somebody who plays. On paper: see `testoil.ts`. */
import { describe, expect, test } from "vitest";
import type { Guest } from "../../play/guest";
import { FIRES } from "../../play/shipwreck";
import type { Patch } from "../../play/slick";
import { SHIP } from "../../play/vessel";
import { paperSea } from "./testoil";

type Sea = ReturnType<typeof paperSea>;
const [ANN, BOB] = [{ id: "ann" }, { id: "bob" }] as unknown as [Guest, Guest];
/** A patch that got as wide as it gets, and burns for a second already. Its flames reach nine tenths of that. */
const fire = (sea: Sea, x: number, y: number, wide: number, more: Partial<Patch> = {}) =>
  sea.oil.spill(x, y, wide, { old: 20, lit: 1, burns: 900, by: ANN, ...more });
/** Steps between two looks at what lies in the fire, and at the piers in it. */
const [LOOK, PIERS] = [12, 60];

describe("a boat in burning oil", () => {
  test("is looked at five times a second, and loses 15 of its health each second", () => {
    const sea = paperSea();
    const boat = sea.boat("splashback", 0, 0);
    fire(sea, 0, 0, 8);
    const later = (n: number) => {
      sea.steps(n);
      return boat.damage;
    };
    expect([later(LOOK - 1), later(1), later(LOOK - 1), later(1)]).toEqual([0, 3, 3, 6]);
    expect(later(LOOK * 3)).toBeCloseTo(15, 9);
    expect(later(LOOK * 40)).toBe(100);
  });

  test("only once some of it burns for 0.4 seconds", () => {
    const sea = paperSea();
    const boat = sea.boat("splashback", 0, 0);
    fire(sea, 0, 0, 8, { lit: 0 });
    // After 24 steps it burns for exactly 0.4, and that is not enough.
    sea.steps(LOOK * 3 - 1);
    expect(boat.damage).toBe(0);
    sea.steps(1);
    expect(boat.damage).toBe(3);
    for (const [lit, lost] of [
      [0.19, 0],
      [0.21, 3],
    ] as const) {
      const other = paperSea();
      const own = other.boat("splashback", 0, 0);
      fire(other, 0, 0, 8, { lit });
      other.steps(LOOK);
      expect(own.damage).toBe(lost);
    }
  });

  test("burns as soon as the flames reach its bow, its stern or its side, also at a slant", () => {
    const burns = (a: number, b: number, name = "splashback", wide = 5) => {
      const sea = paperSea();
      const dir = -2.2;
      const boat = sea.boat(name, 40, -30, dir);
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      const [along, over] = [a * boat.long * 0.32, boat.wide * 0.3 + wide * 0.9];
      const edge = (off: number) => {
        boat.damage = 0;
        sea.oil.all.length = 0;
        const way = Math.hypot(a, b) === 0 ? 0 : 1;
        const [u, v] =
          b === 0 ? [along + Math.sign(a) * (over + off), 0] : [along, b * (over + off)];
        fire(sea, 40 + (c * u - s * v) * way, -30 + (s * u + c * v) * way, wide);
        sea.steps(LOOK);
        return boat.damage > 0;
      };
      return [edge(-0.02), edge(0.02)];
    };
    const just = [true, false];
    expect([burns(1, 0), burns(-1, 0)]).toEqual([just, just]);
    expect([burns(1, 1), burns(1, -1), burns(-1, 1), burns(-1, -1)]).toEqual([
      ...[just, just, just, just],
    ]);
    // Of a long one its middle counts too: a small fire there reaches neither end.
    expect([burns(0, 1, "ferrywell", 1), burns(0, -1, "ferrywell", 1)]).toEqual([just, just]);
  });

  test("is on the account of who lit that fire, and of who it was when nobody did", () => {
    const sea = paperSea();
    const [one, two] = [sea.boat("splashback", 0, 0), sea.boat("splashback", 100, 0)];
    [one.by, two.by] = [BOB, BOB];
    fire(sea, 0, 0, 8);
    fire(sea, 100, 0, 8, { by: null });
    sea.steps(LOOK);
    expect([one.by, two.by]).toEqual([ANN, BOB]);
    expect([one.damage, two.damage]).toEqual([3, 3]);
  });

  test("but not a ship, a container, a wreck, or what is on a bridge", () => {
    const sea = paperSea();
    const [ship, box] = [sea.boat("debtor", 0, 0), sea.boat("steelbox1", 0, 0)];
    const [wreck, high, low] = [0, 0, 0].map(() => sea.boat("splashback", 0, 0));
    const car = sea.boat("merrow", 0, 0);
    if (!wreck || !high || !low) throw new Error("They are there");
    Object.assign(wreck, { damage: 100, by: BOB });
    [high.h, low.h] = [1.51, 1.5];
    fire(sea, 0, 0, 8);
    sea.steps(LOOK);
    // A ship has a rule of its own for what burns at its side: 2 a second.
    expect(ship.damage).toBeCloseTo((2 * LOOK) / 60, 9);
    expect([box.damage, wreck.damage, high.damage]).toEqual([0, 100, 0]);
    expect([ship.by, box.by, wreck.by, high.by]).toEqual([null, null, BOB, null]);
    // A car that fell in burns as well.
    expect([low.damage, car.damage]).toEqual([3, 3]);
  });
});

describe("what nobody took yet", () => {
  test("a boat on its round becomes a real one, and burns at once", () => {
    const sea = paperSea();
    sea.round("in", "tug", 3, 0, 0.5);
    sea.round("beside", "tug", 24, 0);
    sea.round("ship", "boxship", 0, 0);
    sea.round("tractor", null, 1, 0);
    fire(sea, 0, 0, 8);
    sea.steps(LOOK - 1);
    expect(sea.told).toEqual([]);
    sea.steps(1);
    expect(sea.told).toEqual([["offRound", "in"]]);
    expect(sea.loose.map((c) => [c.vehicle.name, c.damage, c.by])).toEqual([["pushover", 3, ANN]]);
  });

  test("it asks for those in a square round the patch, as far as the oil gets", () => {
    const sea = paperSea();
    // The list gives what is 25 metres outside of the square too. So these are in it or not by less than a metre.
    const half = { x: 30, y: -50 };
    for (const [id, dx, dy] of [
      ["east", 1, 0],
      ["west", -1, 0],
      ["north", 0, -1],
      ["south", 0, 1],
    ] as const) {
      // As long as 38 metres: its end is in the flames, though its middle is far away.
      const dir = Math.atan2(dy, dx);
      const far = 8 + 11.5;
      sea.round(id, "barge", half.x + Math.cos(dir) * far, half.y + Math.sin(dir) * far, dir);
    }
    fire(sea, half.x, half.y, 8);
    sea.steps(LOOK);
    expect(sea.told.map(([, id]) => id).sort()).toEqual(["east", "north", "south", "west"]);
  });

  test("a boat at its pier too, when its middle is at most a metre outside of the oil", () => {
    const sea = paperSea();
    sea.taken.add("gone");
    sea.kerb("gone", { x: 0, y: 0, name: "splashback" });
    sea.kerb("tree", { x: 0, y: 0, what: "tree", name: "splashback" });
    sea.kerb("car", { x: 0, y: 0, name: "merrow" });
    sea.kerb("in", { x: -10, y: 21 - 8.99, name: "splashback" });
    sea.kerb("out", { x: -10, y: 21 + 9.01, name: "splashback" });
    sea.kerb("side", { x: -10 - 8.99, y: 21, name: "knot-guilty" });
    sea.kerb("far", { x: -10 + 9.01, y: 21, name: "knot-guilty" });
    fire(sea, -10, 21, 8);
    fire(sea, 0, 0, 3);
    sea.steps(LOOK);
    expect(sea.told).toEqual([
      ["unpark", "in"],
      ["unpark", "side"],
    ]);
    // Once is enough.
    sea.steps(LOOK);
    expect(sea.told).toHaveLength(2);
  });

  test("somebody on a pier or on the shore burns, and runs away from the middle of it", () => {
    const sea = paperSea();
    sea.walker(1, 47.19, 20);
    sea.walker(2, 47.21, 20);
    sea.walker(3, 40, 12.81, { low: 1.5 });
    sea.walker(4, 40, 20, { low: 1.51 });
    sea.walker(5, 40, 20, { indoors: {} as never });
    sea.walker(6, 40, 12.79);
    fire(sea, 40, 20, 8);
    sea.steps(LOOK);
    expect(sea.told).toEqual([
      ["torch", 1, 47.19 - 40, 0, ANN],
      ["torch", 3, 0, 12.81 - 20, ANN],
    ]);
  });

  test("first the boats on their round, then those at a pier, then the people, for one patch after the other", () => {
    const sea = paperSea();
    for (const [k, x] of [0, 200].entries()) {
      sea.walker(k, x, 0);
      sea.kerb(`boat ${k}`, { x, y: 0, name: "splashback" });
      sea.round(`round ${k}`, "tug", x, 0);
    }
    fire(sea, 200, 0, 8, { by: null });
    fire(sea, 0, 0, 8);
    sea.steps(LOOK);
    expect(sea.told).toEqual([
      ...[
        ["offRound", "round 1"],
        ["unpark", "boat 1"],
        ["torch", 1, 0, 0, null],
      ],
      ...[
        ["offRound", "round 0"],
        ["unpark", "boat 0"],
        ["torch", 0, 0, 0, ANN],
      ],
    ]);
  });

  test("oil that only just burns does nothing to them yet, and to a loose boat it does", () => {
    const sea = paperSea();
    const boat = sea.boat("splashback", 0, 0);
    sea.walker(1, 0, 0);
    sea.kerb("boat", { x: 0, y: 0, name: "splashback" });
    sea.round("round", "tug", 0, 0);
    // Somewhere else it burns for longer.
    fire(sea, 500, 0, 8);
    fire(sea, 0, 0, 8, { lit: 0 });
    sea.steps(LOOK * 2);
    expect([sea.told, boat.damage]).toEqual([[], 6]);
    sea.steps(LOOK);
    expect(sea.told).toHaveLength(3);
    // From 0.4 seconds on.
    for (const [lit, all] of [
      [0.21, 3],
      [0.19, 0],
    ] as const) {
      const other = paperSea();
      other.walker(1, 0, 0);
      other.kerb("boat", { x: 0, y: 0, name: "splashback" });
      other.round("round", "tug", 0, 0);
      fire(other, 500, 0, 8);
      fire(other, 0, 0, 8, { lit });
      other.steps(LOOK);
      expect(other.told).toHaveLength(all);
    }
  });
});

describe("a wooden pier in burning oil", () => {
  /** A jetty of ten pieces, one behind the other, at a slant. */
  const jetty = { x: 5, y: -7, long: 30, wide: 3, dir: -0.6 };
  const pieces = (sea: Sea) => [...sea.planks.all];
  /** After how many seconds each piece went, in that order. */
  const goes = (sea: Sea, seconds: number) => {
    const out: [string, number][] = [];
    for (let k = 1; k <= seconds * PIERS; k++) {
      const before = sea.told.length;
      sea.steps(1);
      for (const [what, key] of sea.told.slice(before)) {
        if (what === "splinter") out.push([String(key).split(":").at(-2) as string, k / PIERS]);
      }
    }
    return out;
  };

  /** Right on its fifth piece. */
  const middle = (sea: Sea) => pieces(sea)[4] as { x: number; y: number };
  /** Of every piece in the middle, when nothing gets in between. */
  const USUAL: [string, number][] = [
    ["6", 14],
    ["4", 17],
    ["2", 23],
    ["3", 23],
    ["5", 23],
  ];

  test("falls apart one piece after the other, each at its own moment, at a whole second", () => {
    const sea = paperSea([jetty]);
    const { x, y } = middle(sea);
    fire(sea, x, y, 8);
    expect(goes(sea, 30)).toEqual(USUAL);
    // Nobody throws the pieces anywhere, and it is on the account of who lit it.
    for (const [what, , ...how] of sea.told)
      expect([what, ...how]).toEqual(["splinter", 0, 0, ANN]);
  });

  test("only what stands at seven tenths of the oil, in the water, and on a few posts", () => {
    const sea = paperSea([jetty]);
    const [, , second, third] = pieces(sea);
    const { x, y } = middle(sea);
    if (!second || !third) throw new Error("It has ten");
    sea.sturdy.add(third.key);
    sea.land.push({ x: second.x, y: second.y, r: 0.5 });
    fire(sea, x, y, 8);
    expect(goes(sea, 30).map(([k]) => k)).toEqual(["6", "4", "5"]);

    const [c, s] = [Math.cos(jetty.dir), Math.sin(jetty.dir)];
    /** Which go when the fire is that far past the end of it. */
    const past = (off: number) => {
      const other = paperSea([jetty]);
      const end = pieces(other)[9] as { x: number; y: number };
      const far = 1.5 + 8 * 0.7 + off;
      fire(other, end.x + c * far, end.y + s * far, 8);
      return goes(other, 24).map(([k]) => k);
    };
    expect([past(-0.02), past(0.02)]).toEqual([["9"], []]);
  });

  test("two patches burn a piece no faster than one, and the first one counts", () => {
    const sea = paperSea([jetty]);
    const { x, y } = middle(sea);
    fire(sea, x, y, 8, { by: BOB });
    fire(sea, x, y, 8);
    expect(goes(sea, 30)).toEqual(USUAL);
    expect(sea.told.every((t) => t[4] === BOB)).toBe(true);
  });

  test("stands it for as long again when all fires went out in between, and not when one burned on", () => {
    for (const elsewhere of [false, true]) {
      const sea = paperSea([jetty]);
      const { x, y } = middle(sea);
      const lit = () => fire(sea, x, y, 8);
      if (elsewhere) fire(sea, 900, 900, 3);
      const first = lit();
      expect(goes(sea, 10)).toEqual([]);
      sea.oil.all.splice(sea.oil.all.indexOf(first), 1);
      sea.steps(PIERS);
      lit();
      // The ten seconds that it stood in it count, or they do not.
      expect(goes(sea, 30)).toEqual(USUAL.map(([k, at]) => [k, elsewhere ? at - 10 : at]));
    }
  });

  test("oil that only just burns does nothing to it yet, also when it burns somewhere else for longer", () => {
    // A third of a second before they look at the piers. Only from 0.4 seconds on that time counts.
    for (const [lit, late] of [
      [0, 1],
      [0.06, 1],
      [0.08, 0],
    ] as const) {
      const sea = paperSea([jetty]);
      const { x, y } = middle(sea);
      fire(sea, 900, 900, 3);
      sea.steps(40);
      fire(sea, x, y, 8, { lit });
      const [first] = goes(sea, 30);
      expect(first?.[0]).toBe("6");
      expect(first?.[1]).toBeCloseTo(13 + late + 20 / 60, 9);
    }
  });
});

describe("a part of a pier that floats in burning oil", () => {
  const jetty = { x: 0, y: 0, long: 9, wide: 3 };
  /** Three pieces that float somewhere else, a quarter turn from how they stood. */
  const adrift = (x = 60, y = -40) => {
    const sea = paperSea([jetty]);
    const part = [...sea.planks.all];
    for (const p of part) sea.taken.add(p.key);
    const raft = sea.rafts.comes(1, 1, part, { x, y, dir: Math.PI / 2 });
    return { sea, raft, part };
  };
  const gone = (sea: Sea) => sea.told.map(([what, key]) => [what, String(key).split(":").at(-2)]);

  test("falls apart where it is now, and not where it came from", () => {
    const { sea } = adrift();
    fire(sea, 4.5, 1.5, 8);
    sea.steps(PIERS * 25);
    expect(gone(sea)).toEqual([]);
    // Two patches burn it no faster than one, and the first one counts.
    fire(sea, 60, -40, 8);
    fire(sea, 60, -40, 8, { by: BOB });
    const at: number[] = [];
    for (let k = 1; k <= 25; k++) {
      sea.steps(PIERS);
      while (at.length < sea.told.length) at.push(k);
    }
    const all = ["0", "1", "2"].map((k) => ["splinter", k]);
    expect([gone(sea), at]).toEqual([all, [12, 16, 17]]);
    expect(sea.told.every((t) => t[2] === 0 && t[3] === 0 && t[4] === ANN)).toBe(true);
    expect(sea.rafts.all).toEqual([]);
  });

  test("only the pieces with their middle in the oil", () => {
    // They lie along the y of the map now, three metres apart.
    for (const [off, all] of [
      [3.99, ["0"]],
      [4.01, []],
    ] as const) {
      const { sea } = adrift();
      fire(sea, 60, -40 - 3 - off, 4);
      sea.steps(PIERS * 24);
      expect(gone(sea).map(([, k]) => k)).toEqual(all);
    }
  });
});

describe("somebody who plays", () => {
  test("loses 16 a second in the water or on foot, 5 in a boat, and nothing beside it", () => {
    const sea = paperSea();
    fire(sea, 10, 0, 10);
    fire(sea, 100, 0, 10, { lit: -1 });
    expect([sea.heat(10, 0), sea.heat(10, 0, 0, true)]).toEqual([16, 5]);
    expect([sea.heat(18.99, 0), sea.heat(19.01, 0)]).toEqual([16, 0]);
    expect([sea.heat(10, 8.99), sea.heat(10, 9.01, 0, true)]).toEqual([16, 0]);
    expect(sea.heat(100, 0)).toBe(0);
    // On a bridge nobody feels it.
    expect([sea.heat(10, 0, 1.5), sea.heat(10, 0, 1.51), sea.heat(10, 0, 1.51, true)]).toEqual([
      ...[16, 0, 0],
    ]);
  });

  test("on the deck of a yacht or a ferry it is as in any other boat", () => {
    const sea = paperSea();
    const { vessel } = sea.vessel("tax-haven", 0, 0);
    const { deck } = vessel.plan;
    expect(sea.heat(0, 0, deck)).toBe(0);
    fire(sea, 0, 0, 10);
    expect([sea.heat(0, 0, deck), sea.heat(0, 0, deck, true)]).toEqual([5, 5]);
    expect(sea.heat(-20, 0, deck)).toBe(0);
  });

  test("on the deck of a container ship only its own fires count, one after the other", () => {
    const sea = paperSea();
    const { car, vessel } = sea.vessel("debtor", 300, 40, 2.1);
    const at = (a: number, b: number) => sea.heat(...vessel.toMap(a, b), SHIP.deck);
    fire(sea, 300, 40, 90);
    const [first, last] = [FIRES[0], FIRES.at(-1)];
    if (!first || !last) throw new Error("It has fires");
    const both = () => [at(first[0], first[1]), at(last[0], last[1])];
    expect(both()).toEqual([0, 0]);
    sea.catches(car);
    expect(both()).toEqual([0, 0]);
    // It comes up in three seconds, from its middle.
    sea.town.now += 0.5;
    expect([...both(), at(first[0] + 1, first[1])]).toEqual([14, 0, 0]);
    sea.town.now += 2.5;
    expect([...both(), at(first[0] + 1, first[1])]).toEqual([14, 0, 14]);
    // As far as not quite half of how big it is.
    const edge = first[2] * 0.45;
    expect([at(first[0] + edge - 0.01, first[1]), at(first[0] + edge + 0.01, first[1])]).toEqual([
      ...[14, 0],
    ]);
    expect([at(first[0], first[1] + edge - 0.01), at(first[0], first[1] + edge + 0.01)]).toEqual([
      ...[14, 0],
    ]);
    sea.town.now += 20;
    expect(both()).toEqual([14, 14]);
  });
});
