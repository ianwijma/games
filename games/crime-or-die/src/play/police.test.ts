/** The police on the street: who calls, who sees what, the chase, the search, and the arrest. */
import { describe, expect, test, vi } from "vitest";
import { parkedIn } from "../draw/props";
import { Rides } from "../draw/rides";
import { HANDS_OFF, STEP, speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { type City, defaults, makeCity } from "../map/index";
import { Flow } from "../traffic/flow";
import { CREW, lookOf } from "../traffic/folk";
import type { Walker } from "../traffic/people";
import { wayTo } from "../traffic/ways";
import { noHands, steer } from "./chase";
import { CALL, FORCES, KNOWN, noLaw } from "./law";
import { Patrol, TICK } from "./patrol";
import { PLAIN, testSpot } from "./testspot";
import type { Guest, Loose } from "./town";
import { type Wish, World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

function start() {
  const rides = Rides.of(city);
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = () => {
    const { x, y } = world?.hero ?? HERE;
    return { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 };
  };
  let world: World | null = null;
  flow.advance(100, look());
  const me = new World(flow, HERE.x, HERE.y, parkedIn);
  world = me;
  const { town } = me;
  const { police } = town;
  police.strength = "normal";
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      me.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  /** Until something is true, and after how many seconds that was. */
  const until = (seconds: number, done: () => boolean, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += 0.1) {
      if (done()) return t;
      run(0.1, wish);
    }
    return Number.POSITIVE_INFINITY;
  };
  /** A patrol car with two officers, `x` metres to the side. */
  const patrol = (x: number, y = 0, dir = 0) => {
    const car = town.free(vehicleOf("patrol"), [240, 240, 240], 0.4, HERE.x + x, HERE.y + y, dir);
    car.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
    const unit = new Patrol(police);
    unit.adopt(car);
    police.units.push(unit);
    return unit;
  };
  /** Somebody on the street, so many metres from the player. */
  const somebody = (x: number, y = 0): Walker => {
    const w = flow.people.join(HERE.x + x, HERE.y + y, lookOf(CREW.driver, 7));
    if (!w) throw new Error("no street");
    Object.assign(w, { state: "stand", left: 1e9 });
    return w;
  };
  return { me, hero: me.hero, town, police, flow, run, until, patrol, somebody };
}
/** The player sits in a car here. */
function seat({ me, town }: ReturnType<typeof start>): Loose {
  const car = town.free(vehicleOf("merrow"), [214, 70, 58], 0.4, HERE.x, HERE.y, 0);
  car.driven = false;
  me.hero.car = car;
  return car;
}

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
    run(5.2);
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
    run(5.3);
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

  test("in a shop nobody sees them, and the heat waits outside", () => {
    const { me, police, run } = start();
    police.accuse(me, 1);
    const away = vi.spyOn(me, "away", "get").mockReturnValue(true);
    run(20);
    expect(me.heat).toBe(1);
    expect(me.law.circle).not.toBeNull();
    away.mockRestore();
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
      harmed() {},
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

  test("cash that somebody with two lights dropped gives one more", () => {
    const { me, town, police, run } = start();
    const { x, y } = me.hero;
    town.supplies.drop("cash", x, y, 0, 80, 0, false);
    run(0.1);
    expect(police.fileOf(me).heat).toBe(0);
    town.supplies.drop("cash", x, y, 0, 80, 0, true);
    run(0.1);
    expect(police.fileOf(me).heat).toBe(1);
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
