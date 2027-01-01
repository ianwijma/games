/** Tanks (feedback 230) and the soldier with a rocket launcher (feedback 235): to drive, to steal, and in the hands of the army. */
import { describe, expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { NONE, numberOfArm } from "../../people/arms";
import { CREW, lookOf } from "../../people/folk";
import { actionsOf } from "../../play/actions";
import { CANNON, TANK, trains } from "../../play/army";
import { badgeOf, dealsAt, noGarage, STOCK } from "../../play/garage";
import { ARMY } from "../../play/law";
import type { Loose } from "../../play/loose";
import { Patrol } from "../../play/patrol";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { CARRIER, SQUAD, STANDS_OFF, TANKS } from "./rules-numbers";
import { HOLDS } from "./rules-turret";
import { ownOf } from "./testsquad";

vi.setConfig({ testTimeout: 90_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
/** Without the buses of the timetable: one that explodes decides everything here. */
function start() {
  const own = policeTown(city, HERE);
  const { flow } = own;
  Object.assign(flow, { services: [], bodies: flow.bodies.filter((b) => !b.service) });
  return own;
}
type Own = ReturnType<typeof start>;
const [BAT, SMG, ROCKET] = [numberOfArm("bat"), numberOfArm("smg"), numberOfArm("rocket")];

/** A tank of the army with its crew, so many metres to the side. */
function crewed({ town, police }: Own, x: number, y = 0, dir = 0): Patrol {
  const car = town.free(vehicleOf(TANK), [94, 104, 62], 0.4, HERE.x + x, HERE.y + y, dir);
  car.aboard = [1, 2].map((k) => lookOf(CREW.soldier, k));
  const unit = new Patrol(police);
  unit.adopt(car);
  police.units.push(unit);
  return unit;
}
const carOfUnit = (unit: Patrol): Loose => {
  if (!unit.car) throw new Error("no tank");
  return unit.car;
};
/** Only who is there already comes after them. */
const alone = ({ police }: Own) =>
  vi.spyOn(police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
/** The barrel of the tank they sit in, as a direction on the map. */
const barrel = (car: Loose) => car.dir + (car.arm ?? 0);

describe("in a tank", () => {
  test("whoever drives has the cannon, also with friends, and their own weapon back outside", () => {
    const own = start();
    const { me, run, seat } = own;
    me.finds("smg");
    me.fight.take(BAT);
    const tank = seat(TANK);
    run(0.2);
    expect(me.fight.armed).toBe(CANNON);
    expect(me.fight.left).toBeNull();
    // Nothing else comes out of it.
    expect(me.fight.take(SMG)).toBe(false);
    expect(me.fight.only).toBe("cannon");
    me.friends = [{ id: "x", x: 0, y: 0, h: 0, shop: 0, state: "stand" } as never];
    expect(me.fight.ready).toBe(true);
    // Whoever rides along does nothing in there.
    Object.assign(me.hero, { car: null, rides: tank });
    run(0.1);
    expect(me.fight.ready).toBe(false);
    Object.assign(me.hero, { rides: null });
    run(0.1);
    expect(me.fight.armed).toBe(BAT);
    expect(me.fight.gear[CANNON]).toBe(NONE);
    // Also not out of an odd saved game.
    me.fight.wear(me.fight.gear.map(() => 5));
    expect(me.fight.gear[CANNON]).toBe(NONE);
    expect(me.fight.take(CANNON)).toBe(false);
  });

  test("the turret turns to where they aim, and stays there on the hull", () => {
    const { run, seat } = start();
    const tank = seat(TANK);
    run(0.3, { aim: Math.PI / 2, exact: true });
    const early = barrel(tank);
    expect(early).toBeGreaterThan(0.4);
    expect(early).toBeLessThan(1.2);
    run(1, { aim: Math.PI / 2, exact: true });
    expect(barrel(tank)).toBeCloseTo(Math.PI / 2, 1);
    run(0.5);
    expect(tank.arm).toBeCloseTo(Math.PI / 2, 1);
    // The short way round.
    const car = { dir: 0, arm: 3 };
    trains(car, -3, 0.5);
    expect(car.arm).toBeCloseTo(-3, 5);
  });

  test("a tap waits until the barrel points there, and then one shell comes", () => {
    const own = start();
    const { run, seat, town } = own;
    const tank = seat(TANK);
    const launch = vi.spyOn(town.systems.shells, "shoots");
    run(1 / 60, { tap: true, aim: Math.PI / 2, exact: true });
    run(0.2);
    expect(launch).not.toHaveBeenCalled();
    run(1);
    expect(launch).toHaveBeenCalledTimes(1);
    const [, arm, from] = launch.mock.calls[0] ?? [];
    expect(arm).toBe(CANNON);
    expect(from?.dir).toBeCloseTo(Math.PI / 2, 1);
    // Out of the end of the barrel.
    expect(Math.hypot((from?.x ?? 0) - tank.x, (from?.y ?? 0) - tank.y)).toBeGreaterThan(1);
    // The next one takes a moment.
    run(1, { fire: true, aim: Math.PI / 2, exact: true });
    expect(launch).toHaveBeenCalledTimes(1);
    run(1.5, { fire: true, aim: Math.PI / 2, exact: true });
    expect(launch).toHaveBeenCalledTimes(2);
  });

  test("a shell wrecks a car, a carrier takes two, and another tank three", () => {
    const own = start();
    const { run, seat, town, until } = own;
    seat(TANK);
    const at = (name: string) => {
      const car = town.free(vehicleOf(name), [90, 90, 90], 0.4, HERE.x + 16, HERE.y, 0);
      car.driven = false;
      return car;
    };
    const shells = (car: Loose, enough: number): number => {
      const launch = vi.spyOn(town.systems.shells, "shoots");
      until(20, () => car.damage >= enough, { fire: true, aim: 0, exact: true });
      const { length } = launch.mock.calls;
      launch.mockRestore();
      town.remove(car);
      run(3);
      return length;
    };
    expect(shells(at("merrow"), 100)).toBe(1);
    expect(shells(at(CARRIER), 85)).toBe(2);
    expect(shells(at(TANK), 85)).toBe(3);
  });

  test("bullets do nearly nothing to it, and five rockets are enough", () => {
    const own = start();
    const { me, seat, town } = own;
    const tank = seat(TANK);
    me.hero.car = null;
    town.dent(tank, 100, 0, 0, null);
    expect(tank.damage).toBeLessThan(5);
    tank.damage = 0;
    let rockets = 0;
    while (tank.damage < 85 && rockets < 20) {
      rockets++;
      town.burst(
        { x: tank.x, y: tank.y + 1.6, h: 0 },
        { wrecks: 5.5, pushes: 10.5, spreads: false, pays: 0 },
        null,
        null,
      );
      Object.assign(tank, { x: HERE.x, y: HERE.y });
    }
    expect(rockets).toBe(5);
  });

  test("no bullet comes in through a window, and spikes do nothing to its tracks", () => {
    const own = start();
    const { me, seat, town, run } = own;
    const tank = seat(TANK);
    const mugged = vi.spyOn(me, "mugged");
    for (let k = 0; k < 40; k++) {
      town.shootsAt({ x: HERE.x + 5, y: HERE.y, h: 0 }, me, 1, "army");
    }
    expect(mugged).not.toHaveBeenCalled();
    town.systems.desk.strips.push({ x: tank.x, y: tank.y, dir: 0, long: 8, out: true } as never);
    run(0.3);
    expect(tank.flat).toBe(false);
  });
});

describe("of the army", () => {
  test("comes a while after the carriers, one at a time, and not without end", () => {
    const own = start();
    const { me, police, run } = own;
    Object.assign(me.vitals.endless, { health: true });
    police.accuse(me, ARMY);
    const seen = new Set<Patrol>();
    let most = 0;
    let first = Number.POSITIVE_INFINITY;
    const from = police.now;
    run(240, {}, () => {
      const all = police.units.filter((u) => u.tank && (u.body ?? u.car));
      most = Math.max(most, all.length);
      for (const u of all) {
        if (!seen.has(u)) first = Math.min(first, police.now - from);
        seen.add(u);
        // Whatever they have to do with it, it is gone after a moment.
        if (u.car && police.now - from > 40) u.car.damage = Math.max(u.car.damage, 90);
      }
      Object.assign(police.fileOf(me), { hidden: 0, circle: null });
    });
    expect(first).toBeGreaterThan(20);
    expect(first).toBeLessThan(60);
    expect(most).toBe(1);
    expect(seen.size).toBeGreaterThan(1);
    expect(seen.size).toBeLessThanOrEqual(TANKS.normal);
  });

  test("stops a bit away and its crew stays in it", () => {
    const own = start();
    const { me, police, run } = own;
    alone(own);
    Object.assign(me.vitals.endless, { health: true });
    const unit = crewed(own, -48);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    run(14);
    const car = carOfUnit(unit);
    const far = Math.hypot(car.x - me.hero.x, car.y - me.hero.y);
    expect(far).toBeLessThan(STANDS_OFF + 10);
    expect(far).toBeGreaterThan(STANDS_OFF * 0.4);
    expect(speedOf(car)).toBeLessThan(2);
    expect(unit.onStreet).toHaveLength(0);
    expect(police.has(car)).toBe(true);
  });

  test("holds still before it fires, and the shell goes to where they were", () => {
    const own = start();
    const { me, police, run, until, town } = own;
    alone(own);
    Object.assign(me.vitals.endless, { health: true });
    const unit = crewed(own, -20, 0, Math.PI / 2);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    const sent = vi.spyOn(town, "bombards");
    const car = carOfUnit(unit);
    expect(until(12, () => car.locks === true)).toBeLessThan(12);
    const [arm, spot] = [car.arm, { x: me.hero.x, y: me.hero.y }];
    run(HOLDS * 0.7);
    expect(car.arm).toBe(arm);
    expect(sent).not.toHaveBeenCalled();
    run(HOLDS);
    expect(sent).toHaveBeenCalledTimes(1);
    const [who, number, from, far, out] = sent.mock.calls[0] ?? [];
    expect([who, number, out]).toEqual([me, CANNON, car]);
    if (!from || far === undefined) throw new Error("no shell");
    const end = { x: from.x + Math.cos(from.dir) * far, y: from.y + Math.sin(from.dir) * far };
    expect(Math.hypot(end.x - spot.x, end.y - spot.y)).toBeLessThan(3.5);
    expect(car.locks).toBe(false);
  });

  test("cannot hit who stands right beside it, and whoever climbs in throws the crew out", () => {
    const own = start();
    const { me, police, run, town } = own;
    alone(own);
    Object.assign(me.vitals.endless, { health: true });
    const unit = crewed(own, me.hero.x - HERE.x, me.hero.y - HERE.y + 3.6);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    const sent = vi.spyOn(town, "bombards");
    run(6);
    expect(sent).not.toHaveBeenCalled();
    const tank = carOfUnit(unit);
    Object.assign(me.hero, { x: tank.x, y: tank.y - 2.4, down: 0 });
    expect(me.within()?.label).toBe("Tank");
    expect(me.getIn()).toBe(true);
    run(0.3);
    expect(me.hero.car).toBe(tank);
    expect(unit.car).toBeNull();
    expect(unit.onStreet.length).toBeGreaterThan(0);
    expect(me.fight.armed).toBe(CANNON);
  });

  test("a shell counts without friendly fire too", () => {
    const own = start();
    const { me, police, run, town } = own;
    alone(own);
    town.friendlyFire = false;
    const blasted = vi.spyOn(me, "blasted");
    const { x, y } = me.hero;
    town.bombards(me, CANNON, { x: x - 14, y, h: 0, dir: 0 }, 14.5);
    run(0.6);
    expect(blasted).toHaveBeenCalled();
    expect(me.vitals.health).toBeLessThan(100);
    expect(police.fileOf(me).heat).toBe(0);
  });
});

describe("a rocket launcher", () => {
  const launchers = (unit: Patrol) =>
    unit.officers.filter((o) => o.look.kind.name === "rocketeer").length;

  test("comes for who sits in a tank: one of every six, and they keep it", () => {
    const own = start();
    const { me, police, run, seat, until, town } = own;
    alone(own);
    Object.assign(me.vitals.endless, { health: true });
    const unit = ownOf(own, HERE.x - 26, HERE.y);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    run(3);
    expect(launchers(unit)).toBe(0);
    const tank = seat(TANK);
    run(0.5);
    expect(launchers(unit)).toBe(1);
    expect(unit.officers).toHaveLength(SQUAD.length);
    expect(unit.officers.filter((o) => o.look.kind.name === "soldier")).toHaveLength(3);
    const sent = vi.spyOn(town, "bombards");
    expect(until(25, () => sent.mock.calls.some(([, arm]) => arm === ROCKET))).toBeLessThan(25);
    // Out of the tank again they are still there.
    Object.assign(me.hero, { car: null, x: tank.x, y: tank.y + 4 });
    run(2);
    expect(launchers(unit)).toBe(1);
  });

  test("nobody takes one for any other car", () => {
    const own = start();
    const { me, police, run, seat } = own;
    alone(own);
    Object.assign(me.vitals.endless, { health: true });
    const unit = ownOf(own, HERE.x - 26, HERE.y);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    seat("merrow");
    run(3);
    expect(launchers(unit)).toBe(0);
  });
});

test("out of the garage of a safehouse it is theirs: nobody wants them for it, and no part fits", () => {
  const own = start();
  const { me, town, police } = own;
  expect(STOCK[STOCK.length - 1]?.name).toBe(TANK);
  const garage = noGarage().map((_, k) =>
    k === 0 ? { name: TANK, colour: [94, 104, 62] as const, stands: "in" as const } : null,
  );
  expect(dealsAt(garage, 0, true)).toEqual([{ what: "out", stock: 0 }]);
  const { x, y } = me.hero;
  const car = town.free(vehicleOf(TANK), [94, 104, 62], 0.4, x, y + 2.6, 0, badgeOf(0));
  Object.assign(car, { driven: false, aboard: [] });
  // Nobody steals what they paid for.
  const button = actionsOf(me).find((a) => a.place === "vehicle");
  expect(button).toMatchObject({ label: "Get in your Tank", short: "Get in" });
  expect(me.getIn()).toBe(true);
  expect(me.hero.car).toBe(car);
  expect(police.fileOf(me).heat).toBe(0);
});
