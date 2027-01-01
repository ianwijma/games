/** The police on the street: who calls, who sees what, the chase, the search, and the arrest. */
import { describe, expect, test, vi } from "vitest";
import { speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { Finder } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { HOSPITAL } from "../../people/health";
import { noHands, steer } from "../../play/chase";
import type { Guest } from "../../play/guest";
import {
  ALL_ROUND,
  beatOf,
  CALL,
  DOWNTOWN,
  FACE,
  FORCES,
  FULL_BAG,
  HIDES,
  noLaw,
  QUIET_BEAT,
} from "../../play/law";
import type { Loose } from "../../play/loose";
import { TICK } from "../../play/patroltick";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { noOwn, noShared } from "../../play/upgrades";
import type { World } from "../../play/world";
import { KNOWN } from "../../shops/lawconsts";
import type { Walker } from "../../traffic/walker";
import { wayTo } from "../../traffic/ways";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => policeTown(city, HERE);
/** The player sits in a car here. */
const seat = (own: ReturnType<typeof start>): Loose => own.seat();

describe("somebody calls the police", () => {
  test("a call gives nobody heat: it brings one car that looks around and leaves again", () => {
    const { me, police, until, flow } = start();
    police.reported({ x: HERE.x + 14, y: HERE.y }, false);
    expect(until(60, () => police.units.length > 0)).toBeGreaterThan(FORCES.normal.wait - 0.5);
    expect(police.units).toHaveLength(1);
    const [unit] = police.units;
    const officers = () => flow.people.walkers.filter((w) => w.duty);
    expect(until(90, () => officers().length === 2)).toBeLessThan(90);
    // Close to where it happened, on foot, and in no hurry.
    const near = (w: Walker) => Math.hypot(w.x - HERE.x - 14, w.y - HERE.y) < 26;
    expect(until(15, () => officers().every(near))).toBeLessThan(15);
    for (const w of officers()) expect(w.v).toBeLessThan(3);
    expect(me.heat).toBe(0);
    expect(until(60, () => officers().length === 0)).toBeLessThan(60);
    expect(until(90, () => police.units.length === 0)).toBeLessThan(90);
    expect(unit?.gone).toBe(true);
    expect(me.heat).toBe(0);
  });

  test("who saw it stands still with a phone for three seconds, and then the police know", () => {
    const { me, police, town, run, until, somebody } = start();
    vi.spyOn(police, "dice").mockReturnValue(0);
    const [hit, saw] = [somebody(2), somebody(9)];
    town.runDown(hit, 6, 0, me, true);
    expect(me.heat).toBe(0);
    expect(until(12, () => saw.state === "call")).toBeLessThan(12);
    run(0.2);
    expect(me.law.caller?.left).toBeLessThanOrEqual(CALL);
    const { x = 0, y = 0 } = me.law.caller ?? {};
    expect(Math.hypot(x - saw.x, y - saw.y)).toBeLessThan(0.5);
    const reported = vi.spyOn(police, "reported");
    run(CALL + 0.3);
    expect(reported).toHaveBeenCalledTimes(1);
    expect(saw.state).not.toBe("call");
    expect(me.law.caller).toBeNull();
    expect(me.heat).toBe(0);
  });

  test("with a bag that is too full somebody always calls, and is faster", () => {
    const calls = (cash: number) => {
      const { me, police, town, run, until, somebody } = start();
      // Nobody would call this time.
      vi.spyOn(police, "dice").mockReturnValue(0.99);
      const reported = vi.spyOn(police, "reported");
      Object.assign(me, { score: cash });
      town.shared = noShared();
      const [hit, saw] = [somebody(2), somebody(9)];
      town.runDown(hit, 6, 0, me, true);
      const at = until(12, () => saw.state === "call");
      if (at === Infinity) return null;
      const before = reported.mock.calls.length;
      run(FULL_BAG.call - 0.4);
      expect(reported).toHaveBeenCalledTimes(before);
      run(0.8);
      return reported.mock.calls.length - before;
    };
    expect(calls(1500)).toBeNull();
    expect(calls(2500)).toBe(1);
    expect(FULL_BAG.call).toBeLessThan(CALL);
  });

  test("whoever is stopped in time did not call", () => {
    const { me, police, town, run, until, somebody } = start();
    vi.spyOn(police, "dice").mockReturnValue(0);
    const reported = vi.spyOn(police, "reported");
    const [hit, saw] = [somebody(2), somebody(9)];
    town.runDown(hit, 6, 0, me, true);
    until(12, () => saw.state === "call");
    run(1);
    town.runDown(saw, 6, 0, me, true);
    run(8);
    expect(reported).not.toHaveBeenCalled();
    expect(me.law.caller).toBeNull();
  });

  test("in a world without police nobody calls and nothing gives heat", () => {
    const { me, police, town, run, somebody } = start();
    police.strength = "off";
    vi.spyOn(police, "dice").mockReturnValue(0);
    const [hit, saw] = [somebody(2), somebody(9)];
    town.runDown(hit, 6, 0, me, true);
    town.bang(HERE.x, HERE.y, me);
    police.reported(HERE, true);
    run(12);
    expect(saw.state).not.toBe("call");
    expect(me.heat).toBe(0);
    expect(police.units).toHaveLength(0);
  });

  test("after a hold-up they come, and want whoever is still around for it", () => {
    const { me, police, run, until } = start();
    police.heldUp(me, HERE.x + 10, HERE.y);
    run(2.5);
    expect(police.units).toHaveLength(0);
    // They wait there. Nobody told them before that car came.
    const when = until(60, () => me.heat > 0);
    expect(when).toBeGreaterThan(FORCES.normal.wait - 1);
    expect(when).toBeLessThan(60);
    expect(me.heat).toBe(2);
  });

  test("after a hold-up nobody wants who ran in time", () => {
    const { me, hero, police, run, until } = start();
    police.heldUp(me, HERE.x + 10, HERE.y);
    run(2);
    const far = { x: HERE.x + 300, y: HERE.y };
    Object.assign(hero, me.town.ground.pavement(far.x, far.y));
    expect(until(80, () => me.heat > 0)).toBe(Number.POSITIVE_INFINITY);
    // Later they do not look for them any more.
    Object.assign(hero, { x: HERE.x, y: HERE.y });
    run(1);
    expect(me.heat).toBe(0);
  });
});

describe("what the police see", () => {
  test("only what happens before them, and a shot also behind them", () => {
    const at = (x: number, dir: number, what: "blow" | "shots") => {
      const { me, police, run, patrol } = start();
      patrol(x, 0, dir);
      police.crime(me, what, HERE.x, HERE.y);
      run(0.15);
      return me.heat;
    };
    expect(at(-30, 0, "blow")).toBe(1);
    expect(at(-30, Math.PI, "blow")).toBe(0);
    expect(at(-30, Math.PI, "shots")).toBe(2);
    // Too far away to see it.
    expect(at(-70, 0, "shots")).toBe(0);
    // Right beside them they notice everything.
    expect(at(-7, Math.PI, "blow")).toBe(1);
  });

  test("somebody on foot with a bag that is too full they see from further away", () => {
    /** Whether an officer in a car sees them from so many metres. */
    const sees = (x: number, cash: number, step = 0, drives = false) => {
      const { me, police, run, patrol, town, seat } = start();
      patrol(-x, 0, 0);
      // With days there is a team, and then it matters how much somebody carries.
      town.shared = step < 0 ? null : noShared();
      Object.assign(me, { score: cash, ups: { ...noOwn(), bag: Math.max(0, step) } });
      if (drives) seat();
      police.crime(me, "blow", HERE.x + 400, HERE.y);
      run(0.15);
      return me.heat > 0;
    };
    expect(sees(50, 0)).toBe(true);
    expect(sees(70, 1999)).toBe(false);
    expect(sees(70, 2000)).toBe(true);
    expect(sees(90, 9000)).toBe(false);
    // A bigger bag closes, in a car nobody looks into it, and without days nobody minds.
    expect(sees(70, 4999, 1)).toBe(false);
    expect(sees(70, 5000, 1)).toBe(true);
    expect(sees(70, 9000, 0, true)).toBe(false);
    expect(sees(70, 9000, -1)).toBe(false);
  });

  test("in the dark they see a car without lamps less far, and by day that makes no difference (feedback 311)", () => {
    const sees = (x: number, hour: number, dim: boolean) => {
      const { me, police, run, patrol, seat, flow } = start();
      flow.hour = hour;
      patrol(-x, 0, 0);
      seat().dim = dim;
      police.crime(me, "blow", HERE.x + 400, HERE.y);
      run(0.15);
      return me.heat > 0;
    };
    expect(sees(45, 1, false)).toBe(true);
    expect(sees(45, 1, true)).toBe(false);
    expect(sees(20, 1, true)).toBe(true);
    expect(sees(45, 13, true)).toBe(true);
  });

  test("not through a building", () => {
    const { police, flow, town } = start();
    const [house] = flow.finder.housesIn(HERE.x - 60, HERE.y - 60, HERE.x + 60, HERE.y + 60);
    const [wall] = house ? town.stands.wallsOf(house) : [];
    if (!wall) throw new Error("no building");
    const [c, s] = [Math.cos(wall.dir), Math.sin(wall.dir)];
    const out = wall.long / 2 + 1;
    const [a, b] = [
      { x: wall.x - c * out, y: wall.y - s * out },
      { x: wall.x + c * out, y: wall.y + s * out },
    ];
    expect(police.clear(a, b)).toBe(false);
    expect(police.clear(HERE, { x: HERE.x + 20, y: HERE.y })).toBe(true);
  });

  test("three more things make it worse, but one burst is one thing", () => {
    const { me, police, run, patrol } = start();
    // Somebody who only looks, or they would be arrested halfway.
    const { car } = patrol(-30);
    police.crime(me, "blow", HERE.x, HERE.y);
    for (let k = 0; k < 9; k++) police.crime(me, "blow", HERE.x, HERE.y);
    expect(police.fileOf(me).heat).toBe(1);
    const still = { x: HERE.x - 30, y: HERE.y, dir: 0, vx: 0, vy: 0 };
    for (let k = 0; k < 3; k++) {
      expect(police.fileOf(me).heat).toBe(1);
      run(2.7, {}, () => Object.assign(car as Loose, still));
      police.crime(me, "blow", HERE.x, HERE.y);
    }
    expect(police.fileOf(me).heat).toBe(2);
  });

  test("downtown two more are enough, more people call, and the first car leaves sooner (L4)", () => {
    const at = (downtown: boolean) => {
      const { me, police, run, patrol } = policeTown(city, HERE, downtown);
      const { car } = patrol(-30);
      const still = { x: HERE.x - 30, y: HERE.y, dir: 0, vx: 0, vy: 0 };
      police.crime(me, "blow", HERE.x, HERE.y);
      let more = 0;
      for (; more < 6 && police.fileOf(me).heat < 2; more++) {
        run(2.7, {}, () => Object.assign(car as Loose, still));
        police.crime(me, "blow", HERE.x, HERE.y);
      }
      const other = policeTown(city, HERE, downtown);
      other.police.reported({ x: HERE.x + 14, y: HERE.y }, false);
      return { more, comes: other.until(60, () => other.police.units.length > 0) };
    };
    const [quiet, busy] = [at(false), at(true)];
    expect(new Finder(city).zoneAt(HERE.x, HERE.y)).toBe("downtown");
    expect(quiet.more).toBe(QUIET_BEAT.again);
    expect(busy.more).toBe(DOWNTOWN.again);
    expect(busy.more).toBeLessThan(quiet.more);
    expect(busy.comes).toBeLessThan(quiet.comes - 1);
    expect(FORCES.high.calls * DOWNTOWN.calls).toBeGreaterThan(1);
    expect(beatOf("suburbs")).toBe(QUIET_BEAT);
    expect(beatOf("downtown")).toBe(DOWNTOWN);
  });

  test("hitting an officer, their car, or driving off with it: nobody has to see that", () => {
    const one = start();
    const w = one.somebody(1);
    w.duty = true;
    one.town.runDown(w, 5, 0, one.me, false);
    expect(one.police.fileOf(one.me).heat).toBe(2);

    const two = start();
    const { car } = two.patrol(-40);
    two.town.dent(car as Loose, 5, 1, 0, two.me);
    expect(two.police.fileOf(two.me).heat).toBe(2);

    const three = start();
    const unit = three.patrol(-3);
    three.town.board(three.me, unit.car as Loose);
    expect(three.police.fileOf(three.me).heat).toBe(2);
    // The officers who sat in it stand in the street, and come after them.
    three.run(0.3);
    expect(three.flow.people.walkers.filter((o) => o.duty)).toHaveLength(2);
    expect(three.police.units.some((u) => u.file?.who === three.me)).toBe(true);
  });

  test("a parked car only counts when they see it, and one that was stolen before never", () => {
    const { me, police, town, patrol } = start();
    const crime = vi.spyOn(police, "crime");
    const at = [HERE.x + 2, HERE.y, 0] as const;
    const car = town.free(vehicleOf("merrow"), [214, 70, 58], 0.4, ...at, "place:1");
    car.driven = false;
    patrol(-30);
    town.board(me, car);
    expect(crime).toHaveBeenCalledWith(me, "theft", car.x, car.y);
    expect(police.fileOf(me).heat).toBe(1);
    crime.mockClear();
    town.board(me, car);
    expect(crime).not.toHaveBeenCalled();
  });
});

describe("the chase", () => {
  test("whoever stands still is held, and wakes up in a cell with nothing on them", () => {
    const { me, police, run, until, patrol } = start();
    patrol(-40);
    me.score = 700;
    police.accuse(me, 1);
    expect(until(30, () => me.law.grip > 0.1)).toBeLessThan(30);
    expect(me.arrested).toBe(false);
    expect(until(5, () => me.arrested)).toBeLessThan(5);
    expect(me.score).toBe(0);
    expect(me.lost).toBe(700);
    run(0.2, { push: 1, toward: 0 });
    expect(me.heat).toBe(0);
    expect(me.hero.v).toBe(0);
    run(HOSPITAL + 0.2);
    expect(me.arrested).toBe(false);
    expect(me.gown).toBe("suit");
    expect(me.inside?.unit.mall?.civic?.site.what).toBe("police");
    expect(me.vitals.condition).toBe("up");
  });

  test("when the station of this island is shut they are brought to one that is open", () => {
    const { me, run } = start();
    const [open] = me.stations;
    if (!open) throw new Error("no station");
    const elsewhere = { ...open, house: { ...open.house, island: 99 } };
    vi.spyOn(me, "stations", "get").mockReturnValue([elsewhere]);
    me.jailed();
    run(HOSPITAL + 0.3);
    expect(me.gown).toBe("suit");
    expect(me.inside?.unit.mall?.civic?.site.what).toBe("police");
  });

  test("who runs on is not caught at once, and who gets out of their hands is free", () => {
    const { me, hero, police, until, run, patrol } = start();
    patrol(-40);
    police.accuse(me, 1);
    until(30, () => me.law.grip > 0.3);
    const { grip } = me.law;
    // A few steps away.
    [hero.x, hero.y] = [hero.x + 3, hero.y];
    run(0.35, { push: 1, toward: 0 });
    expect(me.law.grip).toBeLessThan(grip);
    expect(me.arrested).toBe(false);
  });

  test("an officer right behind somebody who runs gets hold of them much slower", () => {
    const grips = (v: number) => {
      const { me, hero, police, run, patrol } = start();
      const unit = patrol(-40);
      police.accuse(me, 1);
      unit.leaveCar();
      // As close as they get, for a second.
      run(1, {}, () => {
        for (const { w } of unit.officers) if (w) Object.assign(w, { x: hero.x - 0.8, y: hero.y });
        hero.v = v;
      });
      return me.law.grip;
    };
    expect(grips(0)).toBeGreaterThan(0.45);
    expect(grips(7)).toBeLessThan(0.35);
    expect(grips(7)).toBeGreaterThan(0);
  });

  test("a car that stands still for three seconds with an officer beside it", () => {
    const own = start();
    const { me, police, until, patrol } = own;
    seat(own);
    patrol(-40);
    police.accuse(me, 1);
    const held = until(30, () => me.law.grip > 0.05);
    expect(held).toBeLessThan(30);
    const took = until(8, () => me.arrested);
    expect(took).toBeGreaterThan(2);
    expect(took).toBeLessThan(5);
    expect(me.hero.car).toBeNull();
  });

  test("out of the circle and unseen the heat is gone, and they know the car for a while", () => {
    const own = start();
    const { me, hero, police, run, until } = own;
    const car = seat(own);
    police.accuse(me, 1);
    run(0.2);
    expect(me.law.seen).toBe(false);
    expect(until(4, () => me.law.circle !== null)).toBeLessThan(2.5);
    expect(me.law.circle?.r).toBe(FORCES.normal.circle[0]);
    expect(me.heat).toBe(1);
    // As far away as the circle is wide.
    Object.assign(car, { x: HERE.x, y: HERE.y + 130 });
    [hero.x, hero.y] = [car.x, car.y];
    run(0.3);
    expect(me.heat).toBe(0);
    expect(me.law.circle).toBeNull();
    expect(me.law.known).toBeGreaterThan(KNOWN - 3);
    // Another colour, and nobody knows it.
    own.town.respray(car, [1, 2, 3]);
    run(0.2);
    expect(me.law.known).toBe(0);
    expect(car.colour).toEqual([1, 2, 3]);
  });

  test("a car they know gives heat as soon as one of them sees it", () => {
    const own = start();
    const { me, police, run, patrol } = own;
    const car = seat(own);
    police.accuse(me, 1);
    run(2);
    // They lose them.
    police.fileOf(me).circle = { x: HERE.x + 500, y: HERE.y, r: 10 };
    run(0.2);
    expect(me.heat).toBe(0);
    expect(me.hero.car).toBe(car);
    patrol(-30);
    run(0.3);
    expect(me.heat).toBe(1);
  });

  /** They lose them where they stand. */
  const lose = ({ me, police, run }: ReturnType<typeof start>) => {
    police.fileOf(me).circle = { x: HERE.x + 500, y: HERE.y, r: 10 };
    run(0.2);
    expect(me.heat).toBe(0);
  };

  test("they know your face for a while, but only from close by", () => {
    const own = start();
    const { me, police, run, patrol } = own;
    police.accuse(me, 1);
    run(2);
    expect(me.law.looks).toBe(KNOWN);
    lose(own);
    expect(me.law.looks).toBeGreaterThan(KNOWN - 3);
    expect(me.law.known).toBe(0);
    // Too far away to see who that is.
    const { car } = patrol(-FACE - 14);
    run(0.3);
    expect(me.heat).toBe(0);
    Object.assign(car as Loose, { x: me.hero.x - FACE + 4, y: me.hero.y });
    run(0.3);
    expect(me.heat).toBe(1);
  });

  test("with other clothes nobody knows your face any more, and after three minutes neither", () => {
    for (const how of ["clothes", "time"]) {
      const own = start();
      const { me, town, police, run, patrol } = own;
      police.accuse(me, 1);
      run(2);
      // While they look at you that does not help.
      Object.assign(police.fileOf(me), { seen: true });
      town.dress([1, 2, 3], null, null);
      expect(police.fileOf(me).looks).toBe(true);
      lose(own);
      if (how === "clothes") town.dress(null, null, [4, 5, 6]);
      else town.now += KNOWN + 1;
      run(0.2);
      expect(me.law.looks, how).toBe(0);
      patrol(-FACE + 6);
      run(0.5);
      expect(me.heat, how).toBe(0);
    }
  });

  test("whoever was only seen in a car can walk away from it", () => {
    const own = start();
    const { me, police, run, patrol } = own;
    seat(own);
    police.accuse(me, 1);
    run(2);
    expect(me.law).toMatchObject({ known: KNOWN, looks: 0 });
    lose(own);
    me.use();
    run(0.2);
    expect(me.hero.car).toBeNull();
    expect(me.law).toMatchObject({ known: 0, looks: 0 });
    patrol(-FACE + 6);
    run(0.5);
    expect(me.heat).toBe(0);
  });

  test("another car, taken where nobody sees it: they only know you from close by", () => {
    const own = start();
    const { me, hero, police, run, patrol } = own;
    seat(own);
    police.accuse(me, 1);
    run(2);
    expect(me.law.circle).not.toBeNull();
    const other = own.town.free(vehicleOf("goliard"), [9, 9, 9], 0.4, HERE.x, HERE.y, 0);
    other.driven = false;
    hero.car = other;
    run(0.2);
    expect(me.law).toMatchObject({ heat: 1, known: 0, looks: 0 });
    // They drive right past, with their eyes on them.
    const { car } = patrol(-30);
    run(0.4);
    expect(me.law.seen).toBe(false);
    Object.assign(car as Loose, { x: other.x - ALL_ROUND + 2, y: other.y });
    run(0.2);
    expect(me.law).toMatchObject({ seen: true, known: KNOWN });
    // The same with another colour on the car they know.
    police.fileOf(me).seen = false;
    own.town.respray(other, [1, 2, 3]);
    expect(police.fileOf(me).car).toBeNull();
  });

  test("whoever hides long enough is free, wherever that is, and more heat takes longer (feedback 259)", () => {
    const hides = (heat: number) => {
      const { me, police, run, until } = start();
      police.accuse(me, heat);
      const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
      run(8);
      expect(me.heat).toBe(heat);
      expect(me.law.circle).not.toBeNull();
      expect(me.law.hides).toBeCloseTo(8 / (HIDES[heat - 1] as number), 1);
      const took = 8 + until(120, () => me.heat === 0);
      away.mockRestore();
      expect(me.law.hides).toBe(0);
      return took;
    };
    for (const heat of [1, 3]) {
      const long = HIDES[heat - 1] as number;
      const took = hides(heat);
      expect(took).toBeGreaterThan(long * 0.85);
      expect(took).toBeLessThan(long * 1.1);
    }
  });

  test("out of sight an officer only knows where they saw somebody last, and looks around there (feedback 260)", () => {
    const { me, hero, police, run, patrol } = start();
    const unit = patrol(-24);
    police.accuse(me, 1);
    unit.leaveCar();
    unit.chase(police.fileOf(me));
    run(0.4);
    const last = { x: hero.x, y: hero.y };
    // Behind a corner, and gone.
    vi.spyOn(police as unknown as { sees: () => boolean }, "sees").mockReturnValue(false);
    const gone = { x: hero.x + 30, y: hero.y };
    let [least, came, roams] = [Number.POSITIVE_INFINITY, false, 0];
    run(11, {}, () => {
      Object.assign(hero, { ...gone, v: 0 });
      for (const w of unit.onStreet) {
        least = Math.min(least, Math.hypot(w.x - gone.x, w.y - gone.y));
        const far = Math.hypot(w.x - last.x, w.y - last.y);
        came ||= far < 2.5;
        if (came) roams = Math.max(roams, far);
      }
    });
    expect(came).toBe(true);
    // They go round the spot, but have no idea where to go from there.
    expect(roams).toBeGreaterThan(3);
    expect(least).toBeGreaterThan(8);
    run(12, {}, () => Object.assign(hero, { ...gone, v: 0 }));
    expect(me.heat).toBe(0);
  });

  test("how many come depends on the heat and on the setting", () => {
    const most = (strength: "low" | "high", heat: number) => {
      const { me, police, run } = start();
      police.strength = strength;
      police.accuse(me, heat);
      let count = 0;
      run(24, {}, () => {
        // Nobody gets close enough to do anything.
        police.fileOf(me).grip = 0;
        count = Math.max(count, police.units.filter((u) => u.file?.who === me).length);
      });
      return count;
    };
    expect(most("low", 1)).toBe(1);
    expect(most("high", 2)).toBeGreaterThan(2);
  });
});

describe("with friends", () => {
  /** Somebody else who plays, far enough away to do nothing. */
  const friend = (at: { x: number; y: number }, near: World["near"]): Guest & { log: string[] } => {
    const log: string[] = [];
    const still = { v: 0, steps: 0, swims: false, down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0 };
    return {
      ...{ log, near, away: false, shop: 0, shake: 0, fair: true, threat: 0, law: noLaw() },
      hero: { ...at, dx: 1, dy: 0, car: null, rides: null, flails: false, ...still },
      focus: () => at,
      holds: () => false,
      struck() {},
      blasted() {},
      quake() {},
      mugged() {},
      glimpse() {},
      bumped() {},
      earned() {},
      takes: () => false,
      cuffed: () => log.push("cuffed"),
      freed: () => log.push("freed"),
      jailed: () => log.push("jailed"),
    };
  };
  const caught = () => {
    const own = start();
    const { me, police, town, until, patrol } = own;
    const other = friend({ x: HERE.x + 12, y: HERE.y - 9 }, town.stands.watch());
    town.guests.push(other);
    const unit = patrol(-40);
    me.score = 500;
    police.accuse(me, 1);
    expect(until(40, () => me.law.cuffs)).toBeLessThan(40);
    return { ...own, unit, car: unit.car as Loose };
  };

  test("they ride to the station in the back, and are in a cell when they get there", () => {
    const { me, until, unit, car, run } = caught();
    expect(me.arrested).toBe(false);
    expect(me.score).toBe(500);
    expect(me.hero.rides).toBe(car);
    // Nobody gets out of there, or takes the wheel.
    expect(me.use()).toBe(false);
    expect(me.canTakeWheel()).toBe(false);
    expect(until(12, () => speedOf(car) > 5)).toBeLessThan(12);
    run(0.1);
    expect(Math.hypot(me.hero.x - car.x, me.hero.y - car.y)).toBeLessThan(1);
    expect(until(45, () => me.arrested)).toBeLessThan(45);
    expect(me.score).toBe(0);
    expect(unit.prisoners).toHaveLength(0);
  });

  test("whoever wrecks that car frees them, with their cash and with heat", () => {
    const { me, until, car, run } = caught();
    until(12, () => speedOf(car) > 5);
    car.damage = 70;
    run(0.3);
    expect(me.law.cuffs).toBe(false);
    expect(me.arrested).toBe(false);
    expect(me.hero.rides).toBeNull();
    expect(me.score).toBe(500);
    expect(me.heat).toBe(1);
  });

  test("nor does anybody stay in that car when no officer is left to drive it", () => {
    const { me, run, unit } = caught();
    // Somebody ran them over while they walked back to it.
    unit.leaveCar();
    run(0.2);
    for (const { w } of unit.officers) if (w) Object.assign(w, { state: "lie", hurt: true });
    run(0.3);
    expect(me.law.cuffs).toBe(false);
    expect(me.hero.rides).toBeNull();
    expect(me.arrested).toBe(false);
    expect(unit.gone).toBe(true);
  });

  test("who does not want to wait is there at once", () => {
    const { me, run } = caught();
    expect(me.giveUp()).toBe(true);
    run(0.3);
    expect(me.arrested).toBe(true);
  });

  test("no bag of their own makes anybody hotter, nor one of nobody", () => {
    const { me, town, police, run } = start();
    const { score } = me;
    const spot = { x: me.hero.x, y: me.hero.y, h: 0 };
    town.systems.finds.drop("cash", spot, { much: 80 });
    run(0.5);
    // Not by walking over it.
    expect(me.score).toBe(score);
    expect(me.pickUp()).toBe(true);
    expect(me.score).toBe(score + 80);
    expect(police.fileOf(me).heat).toBe(0);
    police.accuse(me, 1);
    for (let k = 0; k < 2; k++) {
      expect(me.putDown()).toBe(true);
      expect(me.score).toBe(0);
      expect(me.pickUp()).toBe(true);
    }
    expect(police.fileOf(me).heat).toBe(1);
    expect(me.score).toBe(score + 80);
    // Also not when the police gave up on them in the meantime.
    me.putDown();
    police.forgives(me);
    me.pickUp();
    expect(police.fileOf(me).heat).toBe(0);
  });
});

describe("the hands at the wheel", () => {
  test("a way over the road begins and ends where it has to, without a jump", () => {
    const { flow } = start();
    const to = { x: HERE.x + 210, y: HERE.y + 160 };
    const line = wayTo(flow, { ...HERE, dir: 0 }, to);
    if (!line) throw new Error("no way");
    const far = (s: number, goal: { x: number; y: number }) => {
      const spot = line.locate(s, { x: 0, y: 0 });
      return Math.hypot(spot.x - goal.x, spot.y - goal.y);
    };
    expect(far(0, HERE)).toBeLessThan(12);
    expect(far(line.long, to)).toBeLessThan(50);
    expect(line.long).toBeGreaterThan(Math.hypot(210, 160) * 0.7);
    expect(line.long).toBeLessThan(1500);
  });

  test("it brakes for a wall, and backs away when it is stuck", () => {
    const { town } = start();
    const car = town.free(vehicleOf("patrol"), [240, 240, 240], 0.4, 0, 0, 0);
    const goal = { x: 60, y: 0 };
    const hands = noHands();
    expect(steer(car, goal, 20, hands, TICK, () => false).gas).toBe(1);
    Object.assign(car, { vx: 20 });
    // Everything from ten metres on is a wall.
    expect(steer(car, goal, 20, hands, TICK, (x) => x > 10).brake).toBeGreaterThan(0);
    Object.assign(car, { vx: 0 });
    const tries = Array.from({ length: 14 }, () => steer(car, goal, 20, hands, TICK, (x) => x > 3));
    expect(tries.some((wish) => wish.brake === 1)).toBe(true);
  });
});
