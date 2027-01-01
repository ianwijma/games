/** The army at heat 6: how you get there, who comes and in what, how they shoot, their medic, and no ambulances. */
import { describe, expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { CREW, lookOf } from "../../people/folk";
import { DROPS, isSoldier, paddingOf, shooterFor } from "../../play/army";
import { ALL_OUT, ARMY, chanceOf, FORCES, forHeat, MOST_HEAT, WORSE } from "../../play/law";
import type { Patrol } from "../../play/patrol";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { GUN } from "../../shops/lawconsts";
import type { Walker } from "../../traffic/walker";
import { CARRIER, MENDS, SQUAD } from "./rules-numbers";
import { ownOf } from "./testsquad";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = () => policeTown(city, HERE);
type Own = ReturnType<typeof start>;

/** A carrier with its squad, so many metres to the side. */
const carrier = (own: Own, x: number, y = 0) => ownOf(own, HERE.x + x, HERE.y + y);
const soldiers = (own: Own): Walker[] =>
  own.flow.people.walkers.filter((w) => isSoldier(w.kind.name));

describe("heat 6", () => {
  test("comes after enough of the FBI at heat 5, and nothing is worse than that", () => {
    const { me, police } = start();
    police.accuse(me, ALL_OUT);
    for (let k = 1; k < (WORSE[ALL_OUT] ?? 0); k++) police.enraged(me);
    expect(police.fileOf(me).heat).toBe(ALL_OUT);
    police.enraged(me);
    expect(police.fileOf(me).heat).toBe(ARMY);
    for (let k = 0; k < 20; k++) police.enraged(me);
    expect(police.fileOf(me).heat).toBe(MOST_HEAT);
  });

  test("a bag of somebody they want never makes it a war", () => {
    const { me, police } = start();
    police.accuse(me, ALL_OUT);
    police.handed(me);
    expect(police.fileOf(me).heat).toBe(ALL_OUT);
    police.accuse(me, ARMY);
    police.handed(me);
    expect(police.fileOf(me).heat).toBe(ARMY);
  });

  test("the police and the FBI leave, and carriers come, one after another and no more than there are", () => {
    const own = start();
    const { me, police, run, patrol } = own;
    const old = patrol(-30);
    old.chase(police.fileOf(me));
    Object.assign(me.vitals.endless, { health: true });
    police.accuse(me, ARMY);
    run(1.5);
    expect(old.file).toBeNull();
    const most = forHeat(FORCES.normal.cars, ARMY);
    let highest = 0;
    run(70, {}, () => {
      // Tanks come on top of these: see `tanks.test.ts`.
      const all = police.units.filter((u) => u.file?.who === me && !u.tank);
      highest = Math.max(highest, all.length);
      for (const u of all) if (u.body ?? u.car) expect(u.name).toBe(CARRIER);
    });
    expect(highest).toBeGreaterThan(0);
    expect(highest).toBeLessThanOrEqual(most);
  });
});

describe("a squad", () => {
  test("is six soldiers: one sharpshooter, one medic, and the rest with assault rifles", () => {
    const own = start();
    const unit = carrier(own, -30);
    const kinds = unit.officers.map((o) => o.look.kind.name);
    expect(kinds).toEqual([...SQUAD]);
    expect(kinds.filter((k) => k === "sharpshooter")).toHaveLength(1);
    expect(kinds.filter((k) => k === "warmedic")).toHaveLength(1);
    expect(kinds.filter((k) => shooterFor(k).arm === "rifle")).toHaveLength(4);
  });

  test("stops a bit away, gets out, and comes on foot", () => {
    const own = start();
    const { me, police, run, until } = own;
    Object.assign(me.vitals.endless, { health: true });
    const unit = carrier(own, -50);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    let closest = Number.POSITIVE_INFINITY;
    const out = until(25, () => {
      const { car } = unit;
      if (car) closest = Math.min(closest, Math.hypot(car.x - me.hero.x, car.y - me.hero.y));
      return unit.onStreet.length === SQUAD.length;
    });
    expect(out).toBeLessThan(25);
    // Never as close as a patrol car.
    expect(closest).toBeGreaterThan(DROPS * 0.55);
    const { car } = unit;
    if (!car) throw new Error("no carrier");
    expect(speedOf(car)).toBeLessThan(3.5);
    const far = () => {
      const rifles = unit.officers.filter((o) => o.look.kind.name === "soldier" && o.w);
      const all = rifles.map(({ w }) =>
        Math.hypot((w?.x ?? 0) - me.hero.x, (w?.y ?? 0) - me.hero.y),
      );
      return Math.min(...all);
    };
    const before = far();
    run(6);
    expect(far()).toBeLessThan(before);
    expect(far()).toBeLessThan(shooterFor("soldier").far + 1);
  });

  test("shoots, and that is called the army", () => {
    const own = start();
    const { me, police, until } = own;
    const unit = carrier(own, -20);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    const beaten = vi.spyOn(me.fight, "beaten");
    expect(until(40, () => beaten.mock.calls.length > 0)).toBeLessThan(40);
    expect(beaten.mock.calls[0]?.[3]).toBe("army");
  });

  test("a sharpshooter hurts a lot from far away, but mostly misses who runs", () => {
    const gun = shooterFor("sharpshooter");
    const { aims } = FORCES.normal;
    const still = chanceOf(aims * gun.aims, 30, 0, false, gun);
    const runs = chanceOf(aims * gun.aims, 30, 7, false, gun);
    expect(still).toBeGreaterThan(0.4);
    expect(runs).toBeLessThan(still * 0.45);
    expect(gun.hurts).toBeGreaterThan(GUN.hurts * 4);
    // Never in one shot.
    expect(gun.hurts).toBeLessThan(50);
    expect(gun.draws).toBeGreaterThan(1.5);
  });

  test("takes twice as many bullets as anybody else", () => {
    const own = start();
    const { town, flow } = own;
    const hits = (kind: keyof typeof CREW) => {
      const w = flow.people.join(HERE.x + 5, HERE.y, lookOf(CREW[kind], 7));
      if (!w) throw new Error("no street");
      Object.assign(w, { state: "stand", left: 60 });
      let n = 0;
      while (n < 20 && !["fly", "lie"].includes(w.state)) {
        n++;
        town.punch(w, 34, 1, 0, null, true);
      }
      flow.people.leave(w);
      return n;
    };
    expect(paddingOf("soldier")).toBe(0.5);
    expect([hits("officer"), hits("soldier")]).toEqual([3, 6]);
  });
});

describe("their medic", () => {
  test("helps up who lies there, and then that one fights on", () => {
    const own = start();
    const { me, police, run, until, town, flow } = own;
    Object.assign(me.vitals.endless, { health: true });
    const unit = carrier(own, -22);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    expect(until(20, () => unit.onStreet.length === SQUAD.length)).toBeLessThan(20);
    const [down] = soldiers(own).filter((w) => w.kind.name === "soldier");
    if (!down) throw new Error("no soldier");
    town.runDown(down, 2, 0, null, true);
    run(0.5);
    expect(down.hurt).toBe(true);
    expect(unit.officers.some((o) => o.w === down)).toBe(false);
    let kneels = false;
    const helped = until(30, () => {
      const medics = soldiers(own).filter((w) => w.kind.name === "warmedic");
      kneels ||= medics.some((w) => flow.rescue.kneels(w));
      return !down.hurt;
    });
    // Half a second went by before this began to count.
    expect(helped + 0.5).toBeGreaterThanOrEqual(MENDS - 0.2);
    expect(helped).toBeLessThan(30);
    expect(kneels).toBe(true);
    expect(unit.officers.some((o) => o.w === down)).toBe(true);
    expect(until(10, () => down.state === "work" || down.state === "fight")).toBeLessThan(10);
  });

  test("helps who lies under their carrier from beside it", () => {
    const own = start();
    const { me, police, run, until, town } = own;
    Object.assign(me.vitals.endless, { health: true });
    const unit = carrier(own, -22);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    expect(until(20, () => unit.onStreet.length === SQUAD.length)).toBeLessThan(20);
    const [down] = soldiers(own).filter((w) => w.kind.name === "soldier");
    const { car } = unit;
    if (!down || !car) throw new Error("no soldier, or no carrier");
    town.runDown(down, 2, 0, null, true);
    run(1.2);
    expect(down.state).toBe("lie");
    Object.assign(down, { x: car.x, y: car.y });
    expect(until(30, () => !down.hurt)).toBeLessThan(30);
  });

  test("without one they stay down", () => {
    const own = start();
    const { me, police, run, until, town } = own;
    Object.assign(me.vitals.endless, { health: true });
    const unit = carrier(own, -22);
    police.accuse(me, ARMY);
    unit.chase(police.fileOf(me));
    expect(until(20, () => unit.onStreet.length === SQUAD.length)).toBeLessThan(20);
    // No other squad comes.
    police.fileOf(me).next = Number.POSITIVE_INFINITY;
    const all = soldiers(own);
    const [medic, one] = ["warmedic", "soldier"].map((k) => all.find((w) => w.kind.name === k));
    if (!medic || !one) throw new Error("nobody there");
    town.runDown(medic, 2, 0, null, true);
    town.runDown(one, 2, 0, null, true);
    run(15);
    expect([medic.hurt, one.hurt]).toEqual([true, true]);
  });
});

test("no ambulance goes to a war zone, and when it is over they come again", () => {
  const { me, police, run, somebody, town, flow } = start();
  Object.assign(me.vitals.endless, { health: true });
  const w = somebody(9);
  police.accuse(me, ARMY);
  // Only the police think here: nobody has to come.
  vi.spyOn(police as unknown as { sends: () => void }, "sends").mockImplementation(() => {});
  town.runDown(w, 4, 0, null, true);
  run(45, {}, () => Object.assign(police.fileOf(me), { hidden: 0, circle: null }));
  expect(w.hurt).toBe(true);
  expect(flow.rescue.runs).toHaveLength(0);
  police.forgives(me);
  run(4);
  expect(flow.rescue.runs.length).toBeGreaterThan(0);
});

test("a carrier can be stolen, and takes four times as much as a car", () => {
  const own = start();
  const { me, police, town, run } = own;
  const unit = carrier(own, 0, 6);
  const { car } = unit;
  if (!car) throw new Error("no carrier");
  town.dent(car, 40, 0, 0, null);
  expect(car.damage).toBeCloseTo(10);
  expect(police.stolen(car, me)).toBe(true);
  run(0.2);
  expect(car.aboard).toHaveLength(0);
  expect(unit.car).toBeNull();
  expect(vehicleOf(CARRIER).label).toBe("Army carrier");
  expect(police.units.some((u: Patrol) => u.car === car)).toBe(false);
});
