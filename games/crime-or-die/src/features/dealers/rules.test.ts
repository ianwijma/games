/**
 * What a buyer pays for a car, a boat and a load, why they do not want it, and what they do with it after that, second by second. The mats
 * are on paper: `testdealers.ts`. Where they are in a city: `mats.test.ts`, and in a real harbour: `harbour.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Loose } from "../../play/loose";
import type { Pad } from "../../play/pads";
import { wishOf } from "../../play/wished";
import type { Dealers } from "./rules";
import { carOn, crane, DX, DY, dealersAt, padOf } from "./testdealers";
import type { WantedCar } from "./types";

const near = (n: number) => expect.closeTo(n, 6);
const wants = (name: string, price: number, sold = false): WantedCar => ({
  ...{ name, colour: [200, 30, 30], price, x: 10, y: 20, area: "Cobble Docks", sold },
});
const says = (o: { price: number } | { no: string }) => ("price" in o ? o.price : o.no);
const CHOP = padOf("chop");
const DEN = padOf("chop", { front: "den" });
const SHIP = padOf("export", { crane: crane("spot:0:1", 100, 200) });
const PRESS = padOf("press");
const SHED = padOf("loads");
const DOCK = padOf("dock", { foot: { x: 107, y: 200 } });

describe("the mat that something stands on", () => {
  /** So many metres from the middle of a mat, to one side of it. */
  const off = (pad: Pad, far: number) => ({ x: pad.x - DY * far, y: pad.y + DX * far });

  test("a car within 3.4 metres of its middle, and a boat within 4.6 of one on the water", () => {
    const { dealers } = dealersAt(CHOP, { ...DOCK, x: 500 });
    const at = (name: string, pad: Pad, far: number) => dealers.at(carOn(name, off(pad, far)));
    expect([at("merrow", CHOP, 3.39), at("merrow", CHOP, -3.41)]).toEqual([CHOP, null]);
    const [, dock] = dealers.all as [Pad, Pad];
    expect([at("bobber", dock, 4.59), at("bobber", dock, -4.61)]).toEqual([dock, null]);
    // A boat is not for the one on land, nor a car for the one on the water.
    expect([at("bobber", CHOP, 0), at("merrow", dock, 0)]).toEqual([null, null]);
  });

  test("not high above it, and a boat lies a bit lower than the street", () => {
    const { dealers } = dealersAt(CHOP, { ...DOCK, x: 500 });
    const at = (name: string, h: number, x = 100) => dealers.at(carOn(name, { h, x })) !== null;
    expect([at("merrow", 1), at("merrow", 1.01), at("merrow", -1.01)]).toEqual([
      ...[true, false, false],
    ]);
    expect([at("bobber", -1.6, 500), at("bobber", -1.61, 500)]).toEqual([true, false]);
  });

  test("the second one too, and where two lie close to each other the first of the list", () => {
    const [far, one, two] = [
      ...[padOf("press", { x: 900 }), padOf("chop"), padOf("loads", { x: 101 })],
    ] as [Pad, Pad, Pad];
    const { dealers } = dealersAt(far, one, two);
    expect(dealers.at(carOn("merrow"))).toBe(one);
    expect(dealers.at(carOn("merrow", { x: 103.5 }))).toBe(two);
    expect(dealers.at(carOn("merrow", { x: 905 }))).toBeNull();
  });
});

describe("what they pay", () => {
  const { dealers } = dealersAt();
  const pays = (pad: Pad, name: string, more: Partial<Loose> = {}) =>
    says(dealers.offer(pad, carOn(name, more)));

  test("by what it is worth, and around the corner less than in the harbour", () => {
    // Somebody cheap, in the middle, and expensive.
    expect(["merrow", "nubbin", "fulmine"].map((n) => pays(SHIP, n))).toEqual([200, 500, 1200]);
    expect(["merrow", "nubbin", "fulmine"].map((n) => pays(CHOP, n))).toEqual([140, 350, 840]);
    expect(["jet-lag", "splashback", "aquaholic"].map((n) => pays(DOCK, n))).toEqual([
      ...[140, 350, 840],
    ]);
  });

  test("more for what is heavy, and half more with its trailer", () => {
    expect(["tinker", "cratewell", "goliard", "farhaven"].map((n) => pays(SHED, n))).toEqual([
      ...[260, 650, 1560, 650],
    ]);
    // Of the machines only those that belong in a harbour or in a quarry.
    const machines = ["prongs", "quayhopper", "scrabbler", "earthmaw", "boxgrabber"];
    expect(machines.map((n) => pays(SHED, n))).toEqual([260, 260, 650, 650, 1560]);
    expect(pays(SHED, "goliard", { trailer: {} as never })).toBe(2340);
    expect(pays(DEN, "goliard", { trailer: {} as never })).toBe(1640);
    expect(pays(CHOP, "tinker")).toBe(180);
  });

  test("less for every dent, and from 60 on nothing at all but in the press", () => {
    const damaged = (pad: Pad, name: string) =>
      [1, 25, 59.9, 60, 100].map((damage) => {
        return pays(pad, name, { damage });
      });
    const dented = "Too dented. Try the press";
    expect(damaged(SHIP, "fulmine")).toEqual([1190, 900, 480, dented, dented]);
    expect(damaged(CHOP, "fulmine")).toEqual([830, 630, 340, dented, dented]);
    expect(damaged(DOCK, "aquaholic")).toEqual([
      ...[830, 630, 340, "It would sink on them", "It would sink on them"],
    ]);
    // The press pays for the iron, whatever it was.
    for (const name of ["merrow", "fulmine", "goliard", "stretch"]) {
      expect(damaged(PRESS, name)).toEqual([90, 90, 90, 90, 90]);
    }
  });

  test("the harbour has one for cars and one for what is heavy", () => {
    const [light, heavy] = ["They only take lorries, vans and machines", "Too heavy for the ship"];
    for (const name of ["merrow", "mulligan", "whiskers", "clodhopper", "patrol"]) {
      expect(pays(SHED, name), name).toBe(light);
      expect(pays(SHIP, name), name).toBeTypeOf("number");
    }
    for (const name of ["tinker", "flatbed", "goliard", "farhaven", "prongs"]) {
      expect(pays(SHIP, name), name).toBe(heavy);
      expect(pays(SHED, name), name).toBeTypeOf("number");
    }
  });

  test("a chop shop has a door, that of a safehouse a deep hall, and for a boat there is a cover", () => {
    const big = "Too big for this door. Try the harbour";
    // That one is exactly as long as the door is deep.
    expect(pays(CHOP, "stretch")).toBe(840);
    expect([pays(CHOP, "fire-engine"), pays(DEN, "fire-engine")]).toEqual([big, 350]);
    const trailer = {} as never;
    expect([pays(CHOP, "tinker", { trailer }), pays(DEN, "tinker", { trailer })]).toEqual([
      ...[big, 270],
    ]);
    for (const front of ["dads", "valet"] as const) {
      expect(pays(padOf("chop", { front }), "fire-engine")).toBe(big);
    }
    expect(pays(DOCK, "liquid-asset")).toBe(840);
    expect(pays(DOCK, "ferrywell")).toBe("Where would they hide that?");
    // No boat of the game comes close to what just fits, so these are longer ones. On land nobody needs a cover.
    const longer = (pad: Pad, name: string, long: number) =>
      pays(pad, name, { vehicle: { ...carOn(name).vehicle, long } });
    expect([longer(DOCK, "aquaholic", 20), longer(DOCK, "aquaholic", 20.1)]).toEqual([
      ...[840, "Where would they hide that?"],
    ]);
    expect(longer(SHED, "cratewell", 30)).toBe(650);
  });

  test("nobody pays twice for one that the team bought, the press neither", () => {
    const yours = "This one is yours. You paid for it";
    for (const pad of [CHOP, DEN, SHIP, PRESS]) {
      expect([
        pays(pad, "merrow", { from: "own:0" }),
        pays(pad, "merrow", { from: "own:2" }),
      ]).toEqual([yours, yours]);
      expect(pays(pad, "merrow", { from: "own:3" })).toBeTypeOf("number");
    }
    expect(pays(DOCK, "bobber", { from: "own:1" })).toBe(yours);
  });
});

describe("what was sold before", () => {
  const sells = (dealers: Dealers, pad: Pad, name: string) => {
    const car = carOn(name);
    const price = says(dealers.offer(pad, car));
    dealers.start(pad, car);
    dealers.deals.length = 0;
    return price;
  };

  test("the next one of the same kind brings a fifth less, down to a third, wherever they bring it", () => {
    const { dealers } = dealersAt();
    const all = Array.from({ length: 7 }, () => sells(dealers, SHIP, "fulmine"));
    expect(all).toEqual([1200, 960, 770, 610, 490, 410, 410]);
    expect(sells(dealers, CHOP, "fulmine")).toBe(290);
    // Another one is not of that kind. And what goes in the press counts too.
    expect(sells(dealers, SHIP, "merrow")).toBe(200);
    expect([sells(dealers, PRESS, "merrow"), sells(dealers, PRESS, "merrow")]).toEqual([70, 60]);
    expect([...dealers.sold]).toEqual([
      ["fulmine", 8],
      ["merrow", 3],
    ]);
  });

  test("after a night they want a bit more of it again, and are done with everything", () => {
    const { dealers } = dealersAt();
    dealers.sold.set("merrow", 3).set("fulmine", 1).set("nubbin", 2);
    dealers.start(SHIP, carOn("pipkin"));
    dealers.cubes.push({ x: 1, y: 2, colour: [1, 2, 3], turn: 0 });
    dealers.overnight();
    expect([dealers.deals, dealers.cubes]).toEqual([[], []]);
    expect([...dealers.sold]).toEqual([
      ["merrow", 2],
      ["nubbin", 1],
    ]);
    dealers.overnight();
    expect([...dealers.sold]).toEqual([["merrow", 1]]);
  });

  test("the next town takes over what the last one knew, and nothing else, and each has its own", () => {
    const [{ dealers: old, deals }, { dealers: next }] = [dealersAt(), dealersAt()];
    old.sold.set("merrow", 3).set("fulmine", 1);
    deals(2);
    Object.assign(old, { wanted: { nr: 4, cars: [wants("skarn", 2000)] } });
    expect(old.better).toBe(2);
    old.start(SHIP, carOn("nubbin"));
    next.inherits(old);
    expect([...next.sold]).toEqual([["merrow", 2]]);
    expect([next.better, next.wanted, next.deals]).toEqual([0, { nr: 0, cars: [] }, []]);
    next.start(SHIP, carOn("merrow"));
    expect([old.sold.get("merrow"), old.sold.get("fulmine"), old.deals.length]).toEqual([3, 1, 1]);
    expect(next.sold.get("merrow")).toBe(3);
  });
});

describe("a better deal for the team", () => {
  test("is a tenth more of every price for each step, in dollars by tens", () => {
    const { dealers, deals } = dealersAt();
    Object.assign(dealers, { wanted: { nr: 1, cars: [wants("skarn", 2050)] } });
    const load = carOn("flatbed", { load: 3 });
    const all = [0, 1, 3].map((better) => {
      deals(better);
      const offers = [SHIP, CHOP, PRESS].map((pad) => says(dealers.offer(pad, carOn("merrow"))));
      return [...offers, says(dealers.offer(SHIP, carOn("skarn"))), dealers.loadOf(SHED, load)];
    });
    expect(all).toEqual([
      [200, 140, 90, 2050, 240],
      [220, 150, 100, 2260, 260],
      [260, 180, 120, 2670, 310],
    ]);
  });
});

describe("a car that somebody wants today", () => {
  /** Two of them, and one that was sold already. */
  const list = () => {
    const own = dealersAt();
    const cars = [wants("merrow", 1600, true), wants("skarn", 2000), wants("fulmine", 2900)];
    own.dealers.wanted = { nr: 3, cars };
    return own.dealers;
  };
  const ships = (dealers: Dealers, name: string, more: Partial<Loose> = {}, pad = SHIP) =>
    says(dealers.offer(pad, carOn(name, more)));

  test("pays the same at everybody who buys cars, but not in the press", () => {
    const dealers = list();
    for (const pad of [SHIP, CHOP, DEN]) {
      expect([ships(dealers, "skarn", {}, pad), ships(dealers, "fulmine", {}, pad)]).toEqual([
        ...[2000, 2900],
      ]);
    }
    expect(ships(dealers, "skarn", {}, PRESS)).toBe(90);
    // Any other one of that model counts as well as the one that is parked.
    expect(ships(dealers, "skarn", { from: wishOf(1) })).toBe(2000);
    // One that was sold, and one that nobody asked for.
    expect([ships(dealers, "merrow"), ships(dealers, "nubbin")]).toEqual([200, 500]);
  });

  test("a dent costs something, and too many of them everything", () => {
    const dealers = list();
    expect([1, 45, 59, 60].map((damage) => ships(dealers, "fulmine", { damage }))).toEqual([
      ...[2870, 1600, 1190, "Too dented. Try the press"],
    ]);
    expect([0, 60].map((damage) => dealers.wish(carOn("skarn", { damage })))).toEqual([2000, 800]);
  });

  test("of the one that the team bought nobody wants it", () => {
    const dealers = list();
    for (const from of ["own:0", "own:2"])
      expect(dealers.wish(carOn("skarn", { from }))).toBeNull();
    expect([dealers.wish(carOn("merrow")), dealers.wish(carOn("nubbin"))]).toEqual([null, null]);
  });

  test("the first one is crossed out, and the second one pays as any other car. The list itself stays as it was", () => {
    const dealers = list();
    const before = dealers.wanted;
    dealers.start(SHIP, carOn("skarn"));
    expect(dealers.wanted.cars.map((c) => c.sold)).toEqual([true, true, false]);
    expect(before.cars.map((c) => c.sold)).toEqual([true, false, false]);
    // It is not one too many of its kind.
    expect([dealers.sold.size, ships(dealers, "skarn"), dealers.wish(carOn("skarn"))]).toEqual([
      ...[0, 500, null],
    ]);
    dealers.start(CHOP, carOn("skarn"));
    expect([dealers.sold.get("skarn"), ships(dealers, "skarn")]).toEqual([1, 400]);
  });

  test("in the press it is lost, and they still want one", () => {
    const dealers = list();
    dealers.start(PRESS, carOn("skarn"));
    expect(dealers.wanted.cars.map((c) => c.sold)).toEqual([true, false, false]);
    expect(dealers.sold.get("skarn")).toBe(1);
    expect(ships(dealers, "skarn")).toBe(2000);
  });
});

describe("supplies on a truck", () => {
  test("are for the shed in the harbour, and for less around the corner", () => {
    const { dealers } = dealersAt();
    const pays = (pad: Pad, load?: number) =>
      dealers.loadOf(pad, carOn("flatbed", load === undefined ? {} : { load }));
    expect([pays(SHED, 1), pays(SHED, 8)]).toEqual([80, 640]);
    expect([pays(CHOP, 1), pays(CHOP, 8), pays(DEN, 8)]).toEqual([60, 450, 450]);
    expect([pays(SHED, 0), pays(SHED), pays(CHOP, 0)]).toEqual([null, null, null]);
    expect([SHIP, PRESS, DOCK].map((pad) => pays(pad, 8))).toEqual([null, null, null]);
  });
});

describe("what they do with it", () => {
  /** Whether they are done with it after so many seconds, and not a moment sooner. */
  function takes(pad: Pad, car: Loose, seconds: number): boolean {
    const { dealers } = dealersAt(pad);
    dealers.start(pad, car);
    const early = dealers.goesOn(seconds - 0.01).length;
    return early === 0 && dealers.goesOn(0.02).length === 1 && dealers.deals.length === 0;
  }

  test("the car stands still at once, and is theirs", () => {
    const { dealers } = dealersAt();
    const [car, other] = [carOn("merrow", { vx: 3, vy: 4, spin: 1, wild: true }), carOn("merrow")];
    dealers.start(CHOP, car);
    expect(car).toMatchObject({ vx: 0, vy: 0, spin: 0, wild: false });
    expect(dealers.deals).toEqual([{ pad: CHOP, car, t: 0, gap: 7 }]);
    expect([dealers.holds(car), dealers.holds(other)]).toEqual([true, false]);
    expect([dealers.on(CHOP)?.car, dealers.on(DEN)]).toEqual([car, null]);
    dealers.start(DEN, other);
    expect([dealers.holds(car), dealers.holds(other)]).toEqual([true, true]);
    expect([dealers.on(CHOP)?.car, dealers.on(DEN)?.car]).toEqual([car, other]);
  });

  test("more of them work at the same time, and each is done when it is done", () => {
    const { dealers } = dealersAt();
    const [one, two, three, four] = [1, 2, 3, 4].map(() => carOn("merrow")) as [
      ...[Loose, Loose, Loose, Loose],
    ];
    const [next, last] = [padOf("chop", { x: 300 }), padOf("chop", { x: 600 })];
    dealers.start(CHOP, one);
    dealers.start(PRESS, two);
    dealers.start(next, three);
    expect(dealers.goesOn(1)).toEqual([]);
    dealers.start(last, four);
    const done = dealers.goesOn(2.5);
    expect(done.map((d) => d.car)).toEqual([one, three]);
    expect(dealers.deals.map((d) => [d.car === two, d.car === four, d.t])).toEqual([
      [true, false, 3.5],
      [false, true, 2.5],
    ]);
  });

  test("somebody drives it into the shop, slowly first, and it goes straight", () => {
    expect(takes(CHOP, carOn("merrow"), 3.2)).toBe(true);
    const car = carOn("merrow", { dir: Math.atan2(DY, DX) + 0.5 });
    const seen: number[][] = [];
    const { dealers } = dealersAt(CHOP);
    dealers.start(CHOP, car);
    for (let k = 1; k <= 30; k++) {
      dealers.goesOn(0.1);
      const [dx, dy] = [car.x - 100, car.y - 200];
      // Straight in, and never aside.
      expect(dx * DY - dy * DX).toBeCloseTo(0, 9);
      if (k % 10 === 0) seen.push([dx * DX + dy * DY, car.dir - Math.atan2(DY, DX)]);
    }
    const sum = (upTo: number) =>
      Array.from({ length: upTo }, (_, k) => Math.min(5, Math.max(0, (k + 1) / 10 - 0.8) * 3) / 10);
    const far = (upTo: number) => sum(upTo).reduce((a, b) => a + b, 0);
    expect(seen.map(([a]) => a)).toEqual([near(far(10)), near(far(20)), near(far(30))]);
    // A quarter of what is left in every tenth of a second.
    expect(seen.map(([, turn]) => turn)).toEqual([
      ...[near(0.5 * 0.75 ** 10), near(0.5 * 0.75 ** 20), near(0.5 * 0.75 ** 30)],
    ]);
  });

  test("it turns the short way round, also over the other side of the circle", () => {
    const [west, east] = [padOf("chop", { dx: -1, dy: 0 }), padOf("chop", { dx: 1, dy: 0 })];
    for (const [pad, dir, goes] of [
      [west, -3, -1],
      [west, 3, 1],
      [east, Math.PI * 2 - 0.2, 1],
      [east, 0.2, -1],
    ] as const) {
      const car = carOn("merrow", { dir });
      const { dealers } = dealersAt(pad);
      dealers.start(pad, car);
      dealers.goesOn(0.1);
      expect(Math.sign(car.dir - dir), `${pad.dx} ${dir}`).toBe(goes);
      expect(Math.abs(car.dir - dir)).toBeLessThan(0.06);
      // In one long step it is there, and not past it.
      dealers.goesOn(1);
      expect(Math.cos(car.dir)).toBeCloseTo(pad.dx, 9);
    }
  });

  test("a lorry takes its trailer along, and needs longer", () => {
    const trailer = { x: 90, y: 210 };
    const lorry = carOn("goliard", { trailer: trailer as never });
    const { dealers } = dealersAt(SHED);
    dealers.start(SHED, lorry);
    for (let k = 0; k < 45; k++) dealers.goesOn(0.1);
    expect([lorry.x - 100, lorry.y - 200]).toEqual([near(trailer.x - 90), near(trailer.y - 210)]);
    expect(lorry.x).toBeGreaterThan(107);
    // At a safehouse it is about how long the lorry is. The shed takes as long for everything.
    expect(takes(SHED, carOn("goliard"), 5)).toBe(true);
    expect(takes(SHED, carOn("tinker"), 5)).toBe(true);
    expect(takes(DEN, carOn("fire-engine"), 5)).toBe(true);
    expect(takes(DEN, carOn("stretch"), 3.2)).toBe(true);
  });

  test("a boat drifts to the middle, a cover goes over it, and then nobody has seen a boat", () => {
    expect(takes(DOCK, carOn("bobber"), 4.2)).toBe(true);
    const car = carOn("bobber", { x: 104, y: 198 });
    const { dealers } = dealersAt(DOCK);
    dealers.start(DOCK, car);
    for (let k = 1; k <= 10; k++) {
      dealers.goesOn(0.1);
      const left = 0.85 ** k;
      expect([car.x, car.y]).toEqual([near(100 + 4 * left), near(200 - 2 * left)]);
    }
    // In one long step it is there, and not past it.
    dealers.goesOn(1);
    expect([car.x, car.y]).toEqual([100, 200]);
  });

  test("the jaws of the press close, and a cube of its colour lies beside it", () => {
    const car = carOn("merrow", { colour: [9, 8, 7] });
    const own = dealersAt(PRESS);
    own.dealers.start(PRESS, car);
    const gaps: (number | undefined)[] = [];
    for (const passed of [0.59, 0.41, 1, 0.6, 1.59]) {
      expect(own.dealers.goesOn(passed)).toEqual([]);
      gaps.push(own.dealers.on(PRESS)?.gap);
    }
    expect(gaps).toEqual([7, near(5.92), near(3.22), 1.7, 1.7]);
    expect(own.dealers.cubes).toEqual([]);
    expect(own.dealers.goesOn(0.02)).toHaveLength(1);
    expect([car.x, car.y]).toEqual([100, 200]);
    expect(own.dealers.cubes).toEqual([
      { x: near(100 - DY * 5 - DX), y: near(200 + DX * 5 - DY), colour: [9, 8, 7], turn: 0 },
    ]);
  });

  test("the cubes lie in rows of three, and of the tenth on the oldest one goes", () => {
    const { dealers } = dealersAt(PRESS);
    const colours = Array.from({ length: 11 }, (_, k): [number, number, number] => [k, 0, 0]);
    for (const colour of colours) {
      dealers.start(PRESS, carOn("merrow", { colour }));
      expect(dealers.goesOn(5)).toHaveLength(1);
    }
    expect(dealers.cubes.map((c) => c.colour[0])).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    /** Metres beside the mat, metres before it, and how far it is turned. */
    const lies = dealers.cubes.map(({ x, y, turn }) => {
      const [dx, dy] = [x - 100, y - 200];
      return [dy * DX - dx * DY, -(dx * DX + dy * DY), turn];
    });
    const at = (k: number) => [near(5 + (k % 3) * 1.8), near(1 + Math.floor((k % 9) / 3) * 1.8)];
    // Behind nine that lie there, one that comes takes the first place of them again.
    const places = [2, 3, 4, 5, 6, 7, 8, 9, 9];
    expect(lies).toEqual(places.map((k) => [...at(k), near(k * 1.3)]));
  });

  test("the crane comes down to the car, lifts it, brings it over the ship and lets it down", () => {
    const own = dealersAt(SHIP);
    const { dealers, at, mine } = own;
    const car = carOn("merrow");
    dealers.start(SHIP, car);
    const top = car.vehicle.high + 0.7;
    /** Halfway and at the end of each part of it: how far out the hook is and how high, and how high the car. */
    const parts: readonly (readonly [number, out: number, high: number, h: number])[] = [
      [1.25, -19.5, 19 - (19 - top) / 2, 0],
      [2.5, -19.5, top, 0],
      [4.15, -19.5, 19 - (19 - top) / 2, (19 - top) / 2],
      [5.5, -19.5 + 43.5 * smooth(0.8 / 5.3), 19, 19 - top],
      [7.35, 2.25, 19, 19 - top],
      [10, 24, 19 - 12 * smooth(0.6 / 3.6), 19 - 12 * smooth(0.6 / 3.6) - top],
      [11.2, 24, 13, 13 - top],
      [12.99, 24, 7, 7 - top],
    ];
    let [t, dir] = [0, car.dir];
    for (const [until, out, high, h] of parts) {
      at.time = 50 + until;
      expect(dealers.goesOn(until - t)).toEqual([]);
      t = until;
      const hook = {
        turn: 0,
        out: expect.closeTo(out, 3),
        high: expect.closeTo(high, 3),
        load: null,
      };
      expect([...mine], `after ${until} s`).toEqual([["spot:0:1", { hook, left: null }]]);
      expect(car.h).toBeCloseTo(h, 3);
      if (until <= 2.5) {
        expect([car.x, car.y, car.dir]).toEqual([100, 200, dir]);
        continue;
      }
      expect([car.x, car.y]).toEqual([
        expect.closeTo(100 + DX * out, 3),
        expect.closeTo(200 + DY * out, 3),
      ]);
      // In the wind it turns a bit.
      dir += Math.sin(until * 1.7) * 0.004;
      expect(car.dir).toBeCloseTo(dir, 9);
    }
    at.time = 77;
    expect(dealers.goesOn(0.01).map((d) => d.car)).toEqual([car]);
    // From then on it goes back to its own work.
    const hook = { turn: 0, out: near(24), high: near(7), load: null };
    expect([...mine]).toEqual([["spot:0:1", { hook, left: 77 }]]);
  });

  test("a car on the hook never hangs below the ground, however high it is", () => {
    const { dealers } = dealersAt(SHIP);
    const car = carOn("merrow", { h: 0.5 });
    dealers.start(SHIP, car);
    dealers.goesOn(2.6);
    expect(car.h).toBe(0);
  });
});

/** Slow at both ends, as everything that a crane does. */
function smooth(p: number): number {
  return p * p * (3 - 2 * p);
}
