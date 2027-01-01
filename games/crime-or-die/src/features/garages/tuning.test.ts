/** Nitro and tyres for a car of the team (rows 71, 104 and 135). */
import { describe, expect, test, vi } from "vitest";
import { driveOf, speedOf, turnTo } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Strip } from "../../play/blocks";
import { badgeOf } from "../../play/garage";
import { policeTown } from "../../play/testpolice";
import { PLAIN as PLAIN_CITY, testSpot } from "../../play/testspot";
import {
  BOOST,
  burstOf,
  gripOf,
  holdsSpikes,
  PARTS,
  PLAIN,
  priceOfPart,
  STEPS,
  saysOfPart,
  type Tune,
} from "../../play/tuning";
import { readTune } from "./rules";
import { FILLS, Tank } from "./rules-tank";

vi.setConfig({ testTimeout: 60_000 });

describe("a step", () => {
  test("costs more than the one before it, and does more", () => {
    for (const part of PARTS) {
      const prices = [0, 1, 2].map((step) => priceOfPart(part, step) ?? 0);
      expect(prices, part).toEqual([...prices].sort((a, b) => a - b));
      // Something for the first evening (row 83), and nothing after the last one.
      expect(prices[0]).toBeGreaterThanOrEqual(1000);
      expect(prices[0]).toBeLessThanOrEqual(3000);
      expect(priceOfPart(part, STEPS)).toBeNull();
      const says = [1, 2, 3].map((step) => saysOfPart(part, step));
      expect(new Set(says).size).toBe(3);
    }
    const steps = [0, 1, 2, 3];
    const grips = steps.map((tyres) => gripOf({ ...PLAIN, tyres }));
    expect(grips[0]).toBe(1);
    expect(grips).toEqual([...grips].sort((a, b) => a - b));
    expect(steps.map((tyres) => holdsSpikes({ ...PLAIN, tyres }))).toEqual([
      ...[false, false, false, true],
    ]);
    const bursts = steps.map((nitro) => burstOf({ ...PLAIN, nitro }));
    expect(bursts[0]).toBe(0);
    expect(bursts).toEqual([...bursts].sort((a, b) => a - b));
    expect(BOOST.pull).toBeGreaterThan(1);
    expect(BOOST.top).toBeGreaterThan(1);
  });
});

describe("a tank", () => {
  const tune = { nitro: 2, tyres: 0 };
  const long = burstOf(tune);

  test("burns until it is empty, and is full again after a while", () => {
    const tank = new Tank();
    expect(tank.full(tune)).toBe(1);
    expect(tank.burst(tune)).toBe(true);
    // Not twice at the same time.
    expect(tank.burst(tune)).toBe(false);
    tank.step(long / 2);
    expect(tank.full(tune)).toBeCloseTo(0.5, 5);
    tank.step(long);
    expect(tank.left).toBe(0);
    expect(tank.full(tune)).toBe(0);
    expect(tank.burst(tune)).toBe(false);
    tank.step(FILLS / 2);
    expect(tank.full(tune)).toBeCloseTo(0.5, 5);
    tank.step(FILLS);
    expect(tank.burst(tune)).toBe(true);
  });

  test("a car without it has nothing to burn, and who brakes stops it", () => {
    const tank = new Tank();
    expect(tank.burst(PLAIN)).toBe(false);
    expect(tank.full(PLAIN)).toBe(0);
    tank.burst(tune);
    tank.stop();
    expect(tank.left).toBe(0);
    // What was left of it is gone too.
    expect(tank.burst(tune)).toBe(false);
  });
});

describe("at the wheel", () => {
  const city = makeCity({ ...defaults(), ...PLAIN_CITY });
  const HERE = testSpot(city);
  /** They sit in a car of the team with this in it, on a straight road. */
  const start = (tune: Tune, day = true) => {
    const own = policeTown(city, HERE);
    own.police.strength = "off";
    const car = own.seat("thrumm");
    car.from = badgeOf(1);
    const thrumm = { name: "thrumm", colour: [9, 9, 9], stands: "out", tune } as const;
    own.town.garage = { places: [null, thrumm, null], day };
    return { ...own, car };
  };
  /** How fast it goes after so many seconds with the gas down, and with the button too. */
  const fastIn = (seconds: number, tune: Tune, special = false) => {
    const { car, run } = start(tune);
    run(seconds, { gas: 1, special });
    return speedOf(car);
  };

  test("a burst makes it faster at once, and that wears off again", () => {
    const nitro = { nitro: 3, tyres: 0 };
    expect(fastIn(1.5, nitro, true)).toBeGreaterThan(fastIn(1.5, nitro) * 1.35);
    // Without any the button does nothing.
    expect(fastIn(1.5, PLAIN, true)).toBeCloseTo(fastIn(1.5, PLAIN), 5);
    const { car, me, run } = start(nitro);
    const { top } = driveOf(car);
    /** The street is not that long, so it begins there again every step. */
    const goes = (seconds: number, special = false) =>
      run(seconds, { gas: 1, special }, () => Object.assign(car, { ...HERE, dir: 0 }));
    expect(me.special()).toBe("Nitro");
    Object.assign(car, { vx: top, vy: 0 });
    goes(1.2, true);
    expect(car.burst).toBe(true);
    expect(speedOf(car)).toBeGreaterThan(top * 1.08);
    expect(me.nitro?.burns).toBe(true);
    goes(8);
    expect(car.burst).toBe(false);
    expect(speedOf(car)).toBeLessThanOrEqual(top + 0.1);
    expect(speedOf(car)).toBeGreaterThan(top * 0.9);
    // It fills up by itself, and says how long that still takes.
    expect(me.special()).toMatch(/^Nitro in \d+$/);
    expect(me.boosts()).toBe(false);
    goes(FILLS);
    expect(me.special()).toBe("Nitro");
    expect(me.boosts()).toBe(true);
  });

  test("the brake ends it, and so does getting out", () => {
    const { car, me, run, until } = start({ nitro: 3, tyres: 0 });
    run(0.4, { gas: 1, special: true });
    expect(car.burst).toBe(true);
    run(0.1, { brake: 1 });
    expect(car.burst).toBe(false);
    expect(me.nitro).toMatchObject({ burns: false });
    until(FILLS + 1, () => me.nitro?.wait === 0);
    run(0.3, { gas: 1, special: true });
    expect(car.burst).toBe(true);
    me.leave();
    run(0.1);
    expect(car.burst).toBe(false);
    expect(me.nitro).toBeNull();
  });

  test("two cars of the team: each lets go of its own, and the one that nobody sits in fills up too", () => {
    const { car: first, me, run, seat, town } = start({ nitro: 3, tyres: 0 });
    const garage = town.garage?.places ?? [];
    const van = { name: "packhorse", colour: [9, 9, 9], stands: "out" } as const;
    const places = [garage[0] ?? null, garage[1] ?? null, { ...van, tune: { nitro: 1, tyres: 0 } }];
    town.garage = { places, day: true };
    run(0.3, { gas: 1, special: true });
    expect(first.burst).toBe(true);
    const second = seat("packhorse");
    second.from = badgeOf(2);
    run(0.1);
    // The flames of the first one are gone with who drove it, and the second one is still full.
    expect([first.burst, second.burst ?? false, me.nitro]).toEqual([
      ...[false, false, { full: 1, burns: false, wait: 0 }],
    ]);
    run(1.4, { gas: 1, special: true });
    // A small burst is over by now, and it only just began to fill.
    expect(me.nitro).toMatchObject({ burns: false, wait: 18 });
    expect(me.nitro?.full).toBeLessThan(0.05);
    run(3);
    const later = me.nitro?.full ?? 0;
    me.hero.car = first;
    // It burned on for over two seconds with nobody in it, and began to fill after that.
    expect(me.nitro?.burns).toBe(false);
    expect(me.nitro?.full).toBeGreaterThan(0);
    expect(me.nitro?.full).toBeLessThan(later);
  });

  test("better tyres hold in a corner, and the best ones do not mind spikes", () => {
    /** How far it came round, in radians, with the wheel all the way over. */
    const turns = (tyres: number) => {
      const { car, run } = start({ nitro: 0, tyres });
      Object.assign(car, { vx: Math.cos(car.dir) * 24, vy: Math.sin(car.dir) * 24 });
      run(0.8, { gas: 1, turn: 1 });
      return Math.abs(turnTo(0, car.dir));
    };
    expect(turns(3)).toBeGreaterThan(turns(0) * 1.1);
    expect(turns(1)).toBeGreaterThan(turns(0));
    const spiked = (tyres: number) => {
      const { car, town, police, run } = start({ nitro: 0, tyres });
      vi.spyOn(police.blocks, "tick").mockImplementation(() => {});
      const strip: Strip = { id: 1, x: HERE.x + 5, y: HERE.y, dir: 0, long: 6, out: true };
      town.systems.desk.strips.push(strip);
      run(3, { gas: 1 });
      return car.flat;
    };
    expect([0, 2, 3].map(spiked)).toEqual([true, true, false]);
  });

  test("the police want nothing for a car of theirs that the team owns, at whichever of the three places", () => {
    const { me, town, police, seat } = policeTown(city, HERE);
    /** Somebody gets into a patrol car that is called this. */
    const takes = (from: string) => {
      const car = seat("patrol");
      car.from = from;
      const stolen = police.stolen(car, me);
      town.remove(car);
      return [stolen, police.fileOf(me).heat];
    };
    expect([0, 1, 2].map((place) => takes(badgeOf(place)))).toEqual([
      ...[
        [false, 0],
        [false, 0],
        [false, 0],
      ],
    ]);
    // There is no fourth one, so that is only a name.
    expect(takes(badgeOf(3))).toEqual([true, 2]);
  });

  test("a car that is not of the team has nothing in it", () => {
    const { town, car } = start({ nitro: 3, tyres: 3 });
    expect(town.tuneOf(car)).toEqual({ nitro: 3, tyres: 3 });
    car.from = "";
    expect(town.tuneOf(car)).toBe(PLAIN);
  });
});

test("an older save has neither, and nonsense does not open", () => {
  expect(readTune(undefined)).toEqual(PLAIN);
  expect(readTune({ nitro: 2 })).toEqual({ nitro: 2, tyres: 0 });
  for (const bad of [null, 3, { nitro: 4 }, { tyres: -1 }, { tyres: 0.5 }, { nitro: "1" }]) {
    expect(() => readTune(bad), JSON.stringify(bad)).toThrow();
  }
});
