/**
 * What an explosion does to loose cars, how they fly and what breaks, and a car that burns until it explodes itself. How something with springs
 * flies is in `drive/heft.test.ts`: here the same is done to a copy, and the town has to come to the same. See `blasts.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { hang, STEP } from "../../drive/car";
import { blast } from "../../drive/heft";
import { CARGO, TRAMCAR, vehicleOf } from "../../drive/vehicles";
import { bangOf } from "../bang";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import {
  AT,
  away,
  BANG,
  BIKE,
  BOAT,
  blastTown,
  guest,
  MERROW,
  near6,
  SHIP,
  TANK,
  TURNS,
  VAN,
} from "./testblasts";

vi.setConfig({ testTimeout: 60_000 });

const { OTHER, start } = blastTown();
const BOX = CARGO[0]?.name as string;

// --- Loose cars: how they fly ---

/** What a car does after a bang. */
const flies = ({ vx, vy, vh, spin, heft }: Loose) => ({ vx, vy, vh, spin, heft });

test("what has springs goes up as its springs say, and does not spin by itself", () => {
  for (const dir of TURNS) {
    const { town, make } = start();
    const car = make(MERROW, 5, dir, away(5, dir + 1));
    const own = { ...car };
    expect(blast(own, AT.x, AT.y, 8)).toBe(true);
    town.burst(AT, BANG, null, null);
    expect(car.heft).not.toBeNull();
    expect(flies(car)).toEqual(flies(own));
  }
});

test("what has none slides away: the closer and the lighter the faster, but never faster than twelve", () => {
  for (const dir of TURNS) {
    for (const [far, mass, force] of [
      [6, 12000, (0.25 * 16 * 1500) / 12000 + 1],
      [2, 12000, (0.75 * 16 * 1500) / 12000 + 1],
      [2, 200, 12],
    ] as const) {
      const { town, make } = start();
      const at = away(far, dir);
      const bike = make(BIKE, 0, dir, { ...at, mass, vx: 1, vy: 2, spin: 0.5, dice: 0.8 });
      town.burst(AT, BANG, null, null);
      expect(bike.heft).toBeNull();
      expect(bike.vx).toBeCloseTo(1 + Math.cos(dir) * force, 6);
      expect(bike.vy).toBeCloseTo(2 + Math.sin(dir) * force, 6);
      expect(bike.spin).toBeCloseTo(0.5 + 0.3 * 6, 9);
    }
  }
});

test("of something long the end can be close by, and what is further away stays as it is", () => {
  const { town, make } = start();
  const tries = (far: number, long: number) => {
    town.loose.length = 0;
    const car = make(MERROW, far, 0.6, { long });
    // One that is too far away does not end the list.
    const next = make(MERROW, 1);
    town.burst(AT, BANG, null, null);
    expect(next.damage).toBe(100);
    return [car.damage, car.heft !== null];
  };
  const [stays, slides] = [
    [0, false],
    [30, true],
  ];
  expect([tries(7.99, 4), tries(8.01, 4)]).toEqual([slides, stays]);
  // Exactly there it still counts, and exactly where the wrecks end it is none.
  expect([tries(8, 4), tries(4, 4)]).toEqual([slides, slides]);
  expect([tries(11.49, 12), tries(11.51, 12)]).toEqual([[30, expect.any(Boolean)], stays]);
  // Its end is within what it wrecks, and its middle is not.
  expect(tries(7.49, 12)[0]).toBe(100);
  expect(tries(7.51, 12)[0]).toBe(30);
});

test("what exploded itself does not fly, and a ship only gets a hole", () => {
  const { town, me, make, holed } = start();
  const [car, ship, next] = [make(MERROW, 1), make(SHIP, 1), make(MERROW, 1)];
  town.burst(AT, BANG, me, car);
  expect([car.damage, car.heft, car.by]).toEqual([0, null, null]);
  expect(holed.mock.calls).toEqual([[ship, AT.x, AT.y, BANG, me]]);
  expect([ship.damage, ship.vx, ship.fuse]).toEqual([0, 0, Infinity]);
  expect(next.damage).toBe(100);
});

// --- Loose cars: what breaks ---

test("close by it is a wreck, and those further off explode later, one after the other", () => {
  const { town, me, make } = start();
  const tries = (far: number, more: Partial<Loose> = {}, by: Guest | null = me) => {
    town.loose.length = 0;
    const car = make(MERROW, far, 0.6, { dice: 0.25, ...more });
    town.burst(AT, BANG, by, null);
    return [car.damage, car.fuse, car.by];
  };
  expect(tries(3.99)).toEqual([100, near6(0.4 + 3.99 / 40 + 0.15), me]);
  expect(tries(2)).toEqual([100, near6(0.4 + 0.05 + 0.15), me]);
  // Right on the spot, and with its end there.
  expect(tries(0.2)).toEqual([100, near6(0.4 + 0.005 + 0.15), me]);
  expect(tries(3, { long: 12 })).toEqual([100, near6(0.4 + 0.15), me]);
  expect(tries(4.01)).toEqual([30, Infinity, me]);
  // It was about to go already. Who does it now has done it, whoever broke it before.
  expect(tries(2, { fuse: 0.1, damage: 90, by: OTHER })).toEqual([100, 0.1, me]);
  expect(tries(2, { by: OTHER }, null)).toEqual([100, near6(0.6), OTHER]);
});

test("further away it only gets dents, and never begins to burn. Who broke it before keeps the blame", () => {
  const { town, me, make } = start();
  const tries = (name: string, more: Partial<Loose> = {}) => {
    town.loose.length = 0;
    const car = make(name, 6, 0.6, more);
    town.burst(AT, BANG, me, null);
    expect(car.fuse).toBe(Infinity);
    return [car.damage, car.by];
  };
  expect(tries(MERROW)).toEqual([30, me]);
  expect(tries(MERROW, { damage: 53 })).toEqual([83, me]);
  expect(tries(MERROW, { damage: 60, by: OTHER })).toEqual([84, OTHER]);
  expect(tries(MERROW, { damage: 90 })).toEqual([90, me]);
  // What gets through its armour.
  expect(tries(VAN)).toEqual([15, me]);
  expect(tries(TANK)).toEqual([near6(4.8), me]);
});

test("a big one sets all of that on fire, and it explodes somewhere else a moment later", () => {
  const big = { ...BANG, spreads: true };
  const { town, me, make } = start();
  const tries = (name: string, more: Partial<Loose> = {}, by: Guest | null = me) => {
    town.loose.length = 0;
    const car = make(name, 6, 0.6, { dice: 0.25, ...more });
    town.burst(AT, big, by, null);
    return [car.damage, car.fuse, car.by];
  };
  const later = near6(1 + 1.6 * 0.75 + 0.25 * 1.3);
  expect(tries(MERROW)).toEqual([92, later, me]);
  expect(tries(MERROW, { damage: 95, fuse: 0.5, by: OTHER })).toEqual([95, 0.5, me]);
  expect(tries(MERROW, { by: OTHER }, null)).toEqual([92, later, OTHER]);
  // Armour that can burn. It is so long that its end is closer.
  const end = (6 - (vehicleOf(VAN).long / 2 - 2.5)) / 8;
  expect(tries(VAN)).toEqual([92, near6(1 + 1.6 * end + 0.25 * 1.3), me]);
  // But not a tank and not a container, here a short one so that its end is no closer.
  expect(tries(TANK)).toEqual([near6(4.8), Infinity, me]);
  expect(tries(BOX, { long: 4 })).toEqual([30, Infinity, me]);
});

test("whoever plays and sits at the wheel is not set on fire by a big one that far away", () => {
  const { town, me, make } = start();
  const [mine, next] = [make(MERROW, 6), make(MERROW, 6)];
  me.hero.car = mine;
  town.burst(AT, { ...BANG, spreads: true }, null, null);
  expect([mine.damage, mine.fuse]).toEqual([30, Infinity]);
  expect(next.damage).toBe(92);
  // Close by nothing helps.
  Object.assign(mine, away(2), { damage: 0 });
  town.burst(AT, { ...BANG, spreads: true }, null, null);
  expect(mine.damage).toBe(100);
});

test("who sits at the wheel and who can be hurt is asked of the town, because others know that in another way", () => {
  const { town, me, other, make } = start();
  town.guests.push(other);
  const [mine, next] = [make(MERROW, 6), make(MERROW, 6)];
  vi.spyOn(town, "driverOf").mockImplementation((c) => (c === mine ? me : null));
  const reaches = vi.spyOn(town, "reaches").mockImplementation((_by, to) => to === other);
  town.burst(AT, { ...BANG, spreads: true }, me, null);
  expect([mine.damage, next.damage]).toEqual([30, 92]);
  const felt = () => [me, other].map((g) => vi.mocked(g.blasted).mock.calls.length);
  expect(felt()).toEqual([0, 1]);
  vi.spyOn(town, "tears").mockImplementation(() => {});
  town.boom(3, 4, 0.5, 0, me);
  expect(felt()).toEqual([0, 2]);
  expect(reaches.mock.calls).toEqual([me, other, me, other].map((g) => [me, g]));
});

test("armour takes more than one, and what is made for it gets through faster", () => {
  const { town, me, make } = start();
  type Tries = [name: string, pierces?: number, more?: Partial<Loose>, by?: Guest | null];
  const tries = (...[name, pierces, more = {}, by = me]: Tries) => {
    town.loose.length = 0;
    const car = make(name, 3, 0.6, { dice: 0.25, ...more });
    town.burst(AT, pierces === undefined ? BANG : { ...BANG, pierces }, by, null);
    return [car.damage, car.fuse, car.by];
  };
  expect(tries(VAN)).toEqual([near6(55), Infinity, me]);
  expect(tries(TANK)).toEqual([near6(17.6), Infinity, me]);
  expect(tries(TANK, 2.2, { by: OTHER })).toEqual([near6(38.72), Infinity, me]);
  expect(tries(VAN, 1, { damage: 30, by: OTHER }, null)).toEqual([near6(85), Infinity, OTHER]);
  // The last one: from then on it burns.
  expect(tries(VAN, 1, { damage: 60 })).toEqual([100, near6(0.4 + 0.15), me]);
  expect(tries(VAN, 1, { damage: 60, fuse: 0.2 })).toEqual([100, 0.2, me]);
  expect(tries(VAN, 1, { damage: 44 })).toEqual([near6(99), Infinity, me]);
  // Exactly where the wrecks end it only gets a dent.
  expect(tries(VAN, 1, { ...away(4), long: 4 })).toEqual([15, Infinity, me]);
});

test("a car with others in it flies but does not break, when the rules say so and it is no car that explodes", () => {
  const { town, me, make, spares, owns, provoked } = start();
  const [theirs, next, wreck] = [make(MERROW, 2), make(MERROW, 2), make(MERROW, 9)];
  spares.mockImplementation((c) => c === theirs);
  owns.mockReturnValue(true);
  town.burst(AT, BANG, me, null);
  expect(spares.mock.calls[0]).toEqual([theirs, me]);
  expect([theirs.damage, theirs.by, theirs.heft !== null]).toEqual([0, null, true]);
  expect(provoked.mock.calls).toEqual([[me, next]]);
  expect(next.damage).toBe(100);
  town.burst(AT, BANG, me, wreck);
  expect(theirs.damage).toBe(100);
});

test("the tank that shot it takes no harm, and any other car out of which somebody shot does", () => {
  const { town, me, make } = start();
  const tries = (name: string, safe: boolean) => {
    town.loose.length = 0;
    const [car, next] = [make(name, 2), make(MERROW, 2)];
    town.burst(AT, BANG, me, null, safe ? car : null);
    expect(next.damage).toBe(100);
    return car.damage > 0;
  };
  expect([tries(TANK, true), tries(TANK, false), tries(MERROW, true)]).toEqual([
    ...[false, true, true],
  ]);
});

test("what the army shoots leaves its own cars alone, but not when a car explodes because of it", () => {
  const { town, me, make, owns, provoked } = start();
  const soldier = guest({ police: true });
  const [car, next, wreck] = [make(MERROW, 2), make(MERROW, 2), make(MERROW, 9)];
  owns.mockImplementation((c) => c === car);
  town.burst(AT, BANG, soldier, null);
  expect([car.damage, car.heft !== null, next.damage]).toEqual([0, true, 100]);
  expect(provoked).not.toHaveBeenCalled();
  town.burst(AT, BANG, soldier, wreck);
  expect(car.damage).toBe(100);
  expect(provoked.mock.calls).toEqual([[soldier, car]]);
  // Somebody who plays makes them angry, for each car that it reaches.
  provoked.mockClear();
  Object.assign(next, away(9));
  owns.mockReturnValue(true);
  town.burst(AT, BANG, me, null);
  expect(provoked.mock.calls).toEqual([[me, car]]);
});

// --- A car that burns ---

test("from 85 on it burns for six seconds, and a wreck for two and a half. Whoever sits in it runs", () => {
  const { make, burns, flee, spreads } = start();
  const tries = (damage: number) => {
    const car = make(MERROW, 0, 0.6, { damage });
    flee.mockClear();
    burns(car);
    expect(flee.mock.calls).toEqual(car.fuse === Infinity ? [] : [[car]]);
    return car.fuse;
  };
  expect([84.9, 85, 99.9, 100].map(tries)).toEqual([
    ...[Infinity, near6(6 - STEP), near6(6 - STEP), near6(2.5 - STEP)],
  ]);
  expect(spreads).toHaveBeenCalledTimes(3);
  // They run once.
  const car = make(MERROW, 0, 0.6, { damage: 90, fuse: 3 });
  flee.mockClear();
  burns(car);
  expect([car.fuse, flee.mock.calls.length]).toEqual([near6(3 - STEP), 0]);
});

test("one that is broken for good while it burns has two and a half seconds left at most", () => {
  const { make, burns } = start();
  const left = (damage: number, fuse: number) => {
    const car = make(MERROW, 0, 0.6, { damage, fuse });
    burns(car);
    return car.fuse;
  };
  expect([left(100, 5), left(100, 2.6), left(99.9, 5), left(100, 2)]).toEqual([
    ...[2.5, 2.5, near6(5 - STEP), near6(2 - STEP)],
  ]);
});

test("it sets on fire what is beside it, and a boat the oil that it floats in", () => {
  const { me, make, burns, spreads, oil } = start();
  const car = make(MERROW, 3, 0.6, { damage: 90, h: 0.7, by: me });
  burns(car);
  expect(spreads.mock.calls).toEqual([
    [car.x, car.y, 0.7, 0, near6(car.long / 2 + 0.7), near6(0.2 * STEP), me],
  ]);
  expect(oil).not.toHaveBeenCalled();
  const boat = make(BOAT, 3, 0.6, { damage: 90, by: me });
  burns(boat);
  expect(oil.mock.calls).toEqual([[boat.x, boat.y, boat.long / 2, me]]);
  expect(spreads).toHaveBeenCalledTimes(2);
});

test("steel does not burn: a container is whole again, and a ship is left alone", () => {
  const { town, make, burns, flee, spreads } = start();
  const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
  const [box, ship] = [make(BOX, 0, 0, { damage: 95 }), make(SHIP, 0, 0, { damage: 95 })];
  for (const c of [box, ship]) burns(c);
  expect([box.damage, box.fuse, ship.damage, ship.fuse]).toEqual([0, Infinity, 95, Infinity]);
  for (const spy of [flee, spreads, burst]) expect(spy).not.toHaveBeenCalled();
});

test("when its time is over it explodes, once: it is a wreck that burns, and who broke it did that", () => {
  const { town, me, make, burns, kindle, spreads } = start();
  const seen: unknown[] = [];
  const burst = vi.spyOn(town, "burst").mockImplementation((at, bang, by, car) => {
    seen.push([at, bang, by, car, car?.damage, car?.fuse, kindle.mock.calls.length]);
  });
  const car = make(MERROW, 3, 0.6, { damage: 90, fuse: STEP * 1.5, h: 0.7, by: me });
  // Somebody else set something off a moment ago. This one is not theirs.
  town.chains.set(OTHER, 99);
  burns(car);
  expect(burst).not.toHaveBeenCalled();
  burns(car);
  const { x, y } = car;
  expect(seen).toEqual([[{ x, y, h: 0.7 }, bangOf(car), me, car, 100, -2, 1]]);
  expect(kindle.mock.calls).toEqual([[null, car]]);
  spreads.mockClear();
  burns(car);
  expect([burst.mock.calls.length, spreads.mock.calls.length]).toEqual([1, 0]);
  // One whose time was over a moment ago goes too, and a second later it counts as one that went.
  for (const fuse of [STEP, 0, -1, -1.1]) burns(make(MERROW, 3, 0.6, { damage: 90, fuse }));
  expect(burst).toHaveBeenCalledTimes(4);
});

test("a lorry with a tank explodes where the tank is, and with any other trailer where the lorry is", () => {
  for (const dir of TURNS) {
    const { town, make, burns } = start();
    const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
    const goes = (kind: "tank" | "box") => {
      const lorry = make("goliard", 0, dir, { damage: 100, fuse: 0 });
      hang(lorry, kind, dir);
      const { trailer } = lorry;
      const bang = bangOf(lorry);
      burst.mockClear();
      burns(lorry);
      return { lorry, trailer, bang, said: burst.mock.lastCall };
    };
    const { lorry, trailer, bang, said } = goes("tank");
    expect(said).toEqual([{ x: trailer?.x, y: trailer?.y, h: 0 }, bang, null, lorry]);
    expect(bang.wrecks).toBe(25);
    expect(lorry.trailer).toBeNull();
    const box = goes("box");
    expect(box.said).toEqual([
      ...[{ x: box.lorry.x, y: box.lorry.y, h: 0 }, box.bang, null, box.lorry],
    ]);
    expect(box.lorry.trailer).toBe(box.trailer);
    expect(box.trailer).not.toBeNull();
  }
});

test("the cars of a tram explode one after the other, and nothing else waits for that", () => {
  const { town, make, burns } = start();
  const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
  const over = { damage: 100, fuse: 0 };
  const [first, second, car] = [make(TRAMCAR, 0, 0, over), make(TRAMCAR, 0, 0, over), make(MERROW)];
  Object.assign(car, over);
  const all = [first, second, car];
  for (const c of all) burns(c);
  const gone = () => burst.mock.calls.map(([, , , c]) => all.indexOf(c as Loose));
  expect(gone()).toEqual([0, 2]);
  expect([second.fuse, second.damage]).toEqual([near6(0.4), 100]);
  town.now = 50.3;
  second.fuse = 0;
  burns(second);
  expect([gone(), second.fuse]).toEqual([[0, 2], near6(0.1)]);
  town.now = 50.41;
  second.fuse = 0;
  burns(second);
  expect(gone()).toEqual([0, 2, 1]);
  // From that one on the next one waits again.
  const third = make(TRAMCAR, 0, 0, over);
  town.now = 50.5;
  burns(third);
  expect([burst.mock.calls.length, third.fuse]).toEqual([3, near6(0.31)]);
});
