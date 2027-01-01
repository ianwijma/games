/** Safehouses you walk into: see docs/crime-or-die/safehouses.md. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, mostFor } from "../people/arms";
import { FULL } from "../people/health";
import { DENS } from "../shops/buildingsites";
import {
  across,
  arrivesAt,
  asksSide,
  CONTROL,
  denDoor,
  densOf,
  GO,
  inBay,
  isAtControl,
  isAtGo,
  isAtPig,
} from "../shops/den";
import { entrancesOf } from "../shops/entrances";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { actionsOf, wanted } from "./actions";
import { chopsOf, garageOnRight } from "./chops";
import { homesOf } from "./homes";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
// Here they are asked for before there is a town.
asksSide(garageOnRight);
const ALL = densOf(city);

/** Somebody on the street before the door of this one. */
function begin(u: Unit) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const [x, y] = denDoor(u, 2.5);
  let world: World | null = null;
  const look = () => {
    const at = world?.hero ?? { x, y };
    return { x0: at.x - 60, y0: at.y - 45, x1: at.x + 60, y1: at.y + 45 };
  };
  flow.advance(100, look());
  world = new World(flow, x, y, parkedIn);
  const me = world;
  // Right before the door, and not where the pavement is.
  Object.assign(me.hero, { x, y });
  me.town.police.strength = "off";
  let now = 100;
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      me.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  run(0.4);
  /** Which way that is on the map: inwards, or along the front. */
  const inwards = Math.atan2(u.ux, -u.uy);
  const goes = (a: number, b: number) => {
    const [px, py] = onMapOf(u, a, b);
    Object.assign(me.hero, { x: px, y: py, v: 0 });
    run(0.1);
  };
  const at = () => inUnit(u, me.hero.x, me.hero.y);
  return { me, town: me.town, run, goes, inwards, at };
}

describe("the safehouses", () => {
  test("every one on the map can be entered, and no two look the same", () => {
    expect(ALL).toHaveLength(homesOf(city).length);
    expect(new Set(ALL.map((u) => u.mall?.den?.style)).size).toBe(ALL.length);
    for (const [k, u] of ALL.entries()) {
      const spot = homesOf(city)[k] as { x: number; y: number };
      expect(Math.hypot(u.house.x - spot.x, u.house.y - spot.y), u.title.name).toBeLessThan(2);
      // Whatever has to stand somewhere stays away from its door.
      expect(entrancesOf(city, u.house).map((e) => e.what)).toContain("safehouse");
    }
  });

  test("have the same floor and the same shops, in every theme and in other cities", () => {
    const every = ["other-37", "other-74"].flatMap((seed) =>
      densOf(makeCity({ ...defaults(), seed })),
    );
    expect(new Set([...ALL, ...every].map((u) => u.mall?.den?.style)).size).toBe(DENS.length);
    const [first] = ALL;
    // Or that floor the other way round, to the centimetre.
    const plan = (u: Unit) => {
      const { tills, wide, deep, door } = roomOf(u);
      const on = (a: number) => Math.round(across(u, a) * 100) / 100;
      const pays = tills.map((t) => [{ ...t.pay, a: on(t.pay.a) }, t.of?.title.name]);
      return { wide, deep, door: on(door), tills: pays };
    };
    for (const u of every) expect(plan(u), u.title.name).toEqual(plan(first as Unit));
  });

  test("you can walk from the door to everything in there", () => {
    for (const u of ALL) {
      const room = roomOf(u);
      const inside = new Inside(u, room);
      const door = { a: room.door, b: 1.2 };
      const at = (a: number, b: number) => ({ a: across(u, a), b });
      const go = at((GO.a0 + GO.a1) / 2, (GO.b0 + GO.b1) / 2);
      const goals = [
        go,
        at(20, 17.6),
        at(18, 2.6),
        ...room.tills.map((t) => t.pay),
        ...Array.from({ length: 8 }, (_, n) => arrivesAt(u, n)),
      ];
      for (const goal of goals) {
        const name = `${u.title.name}: ${goal.a.toFixed(1)}, ${goal.b.toFixed(1)}`;
        const way = room.grid.path(door, goal, () => true);
        expect(way, name).not.toBeNull();
        const stays = inside.push(goal, 0.3);
        expect(Math.hypot(stays.a - goal.a, stays.b - goal.b), name).toBeLessThan(0.05);
      }
      expect(isAtGo(u, go)).toBe(true);
      expect(isAtControl(u, at(20, CONTROL.b0 + 0.8))).toBe(true);
      expect(isAtPig(u, at(18, 2.6))).toBe(true);
    }
  });

  test("are as big outside as inside, more or less (feedback 254)", () => {
    for (const seed of ["one", "six", "seven"]) {
      for (const u of densOf(makeCity({ ...defaults(), seed }))) {
        expect(u.house.width * u.house.depth, u.title.name).toBeGreaterThan(u.wide * u.deep * 0.8);
      }
    }
  });

  test("have their cars on the side where the garage door is on the street (feedback 237)", () => {
    let [left, right, own] = [0, 0, 0];
    for (const seed of ["one", "two", "six"]) {
      const other = makeCity({ ...defaults(), seed });
      const { works } = new Flow(other, []);
      const dens = densOf(other);
      const doors = chopsOf(other, works).filter((c) => c.front === "den");
      expect(doors).toHaveLength(dens.length);
      for (const u of dens) {
        const { house: h } = u;
        const door = doors.find((c) => c.of === `${h.island}:${h.index}`);
        if (!door) throw new Error("no garage door");
        // Seen from the front door, along the front.
        const [x, y] = denDoor(u, 0);
        const out = (door.x - x) * u.ux + (door.y - y) * u.uy;
        const car = inBay(u, 1, { long: 4.5, wide: 1.8 });
        const inside = (car.a0 + car.a1) / 2 - roomOf(u).door;
        // A door in the wall behind the house can lie on either side of the middle.
        if (Math.abs(out) > 3) expect(Math.sign(inside), u.title.name).toBe(Math.sign(out));
        if (inside < 0) left++;
        else right++;
        if (Math.hypot(door.x - h.x, door.y - h.y) < Math.max(h.width, h.depth) * 0.75) own++;
      }
    }
    // Both ways round are there, and most of them have it in their own wall.
    expect(Math.min(left, right)).toBeGreaterThan(0);
    expect(own).toBeGreaterThan((left + right) * 0.7);
  });

  test("a new town says on which side that is, whatever was loaded before it", () => {
    asksSide(() => false);
    // The city of the other tests has all of them on the left.
    const made = makeCity({ ...defaults(), seed: "one" });
    const sidesOf = (other: City, towns: number) => {
      for (let n = 0; n < towns; n++) new World(new Flow(other, []), 0, 0, parkedIn);
      return densOf(other).map((u) => u.mall?.den?.flip);
    };
    const sides = sidesOf(made, 1);
    expect(sides).toEqual([false, false, true, false]);
    // Every page and the host have a town, so it is said more than once. A copy: nobody asked anything about it yet.
    expect(sidesOf({ ...made }, 2)).toEqual(sides);
  });
});

describe("walking in", () => {
  test("only the door leads in, however far the hall goes on below the houses beside it", () => {
    const u = ALL[0] as Unit;
    const t = begin(u);
    expect(t.me.inside).toBeNull();
    t.run(1.6, { push: 1, toward: t.inwards });
    expect(t.me.inside?.unit.title.name).toBe(u.title.name);
    expect(t.me.safe).toBe(true);
    // And out again the same way.
    t.goes(across(u, 14), 1.4);
    t.run(1.4, { push: 1, toward: t.inwards + Math.PI });
    expect(t.me.inside).toBeNull();
    // On the street above the middle of the hall nobody is in it.
    t.goes(across(u, 30), 12);
    expect(t.me.inside).toBeNull();
  });

  test("every weapon works in there, but nothing breaks or burns and nobody gets hurt (feedback 227)", () => {
    for (const [k, arm] of ARMS.entries()) {
      // Nobody walks in there with the cannon of a tank.
      if (arm.mounted) continue;
      const u = ALL[k % ALL.length] as Unit;
      const t = begin(u);
      const { me, town } = t;
      t.run(1.6, { push: 1, toward: t.inwards });
      me.fight.wear(ARMS.map((_, n) => mostFor(n, "normal")));
      me.fight.take(k);
      const [guns] = roomOf(u).tills.slice(1);
      if (!guns) throw new Error("nobody sells guns here");
      // Right at whoever works there, over their counter.
      t.goes(guns.pay.a, guns.pay.b);
      const [x, y] = onMapOf(u, guns.pay.a - guns.pay.da * 3, guns.pay.b - guns.pay.db * 3);
      const aim = Math.atan2(y - me.hero.y, x - me.hero.x);
      const bullets = me.fight.left ?? 0;
      const gone = town.stands.taken.size;
      for (const way of [aim, aim + Math.PI]) {
        t.run(1.2, { fire: true, tap: true, aim: way });
        t.run(1.6);
      }
      const name = arm.label;
      if (arm.gun) expect(me.fight.left, name).toBeLessThan(bullets);
      expect(me.fight.blows, name).toBeGreaterThan(0);
      expect(me.vitals.health, name).toBe(FULL);
      expect(town.systems.fire.spread.all, name).toHaveLength(0);
      expect(town.stands.taken.size, name).toBe(gone);
      expect(
        me.inside?.people.every((p) => p.down <= 0),
        name,
      ).toBe(true);
      expect(me.hero.down, name).toBeLessThanOrEqual(0);
    }
  });

  test("nobody drives into it", () => {
    const u = ALL[0] as Unit;
    const out = begin(u);
    const [x, y] = denDoor(u, 12);
    const car = out.town.free(vehicleOf("merrow"), [9, 9, 9], 0.5, x, y, out.inwards);
    const [vx, vy] = [Math.cos(out.inwards) * 25, Math.sin(out.inwards) * 25];
    Object.assign(car, { driven: false, vx, vy });
    out.me.hero.car = car;
    out.run(1.2, { gas: 1 });
    expect(out.town.stands.isOpen(u)).toBe(false);
    expect(inUnit(u, car.x, car.y).b).toBeLessThan(1);
  });

  test("they sell the heavy guns and bullets, and patch you up", () => {
    const u = ALL[0] as Unit;
    const t = begin(u);
    t.run(1.6, { push: 1, toward: t.inwards });
    const [upgrades, guns, doctor] = roomOf(u).tills;
    // Nobody is in a team here, so there is only something for themselves.
    t.goes(upgrades?.pay.a ?? 0, upgrades?.pay.b ?? 0);
    expect(t.me.offer()?.goods.map((g) => g.name)).toEqual([
      ...["Tough skin", "Better vests", "First aid"],
    ]);
    t.me.score = 1500;
    expect(t.me.buy(0)).toBe(true);
    expect(t.me.score).toBe(500);
    expect(t.me.ups).toEqual({ body: 1, vest: 0, aid: 0, bag: 0 });
    expect(t.me.offer()?.goods[0]?.price).toBe(5000);
    t.goes(guns?.pay.a ?? 0, guns?.pay.b ?? 0);
    const names = (t.me.offer()?.goods ?? []).map((g) => g.does);
    expect(names).toEqual([
      ...["bullets", "fireworks", "flamer", "rifle", "launcher", "sniper", "rocket", "minigun"],
    ]);
    t.me.score = 3000;
    expect(t.me.buy(4)).toBe(true);
    expect(t.me.score).toBe(200);
    // The team pays when there is one, and nobody with their own cash.
    const spent: number[] = [];
    Object.assign(t.town, { wallet: 4000, spends: (n: number) => spent.push(n) });
    expect(t.me.funds).toBe(4000);
    expect(t.me.buy(7)).toBe(false);
    expect(t.me.buy(6)).toBe(true);
    expect(spent).toEqual([3500]);
    expect(t.me.score).toBe(200);
    t.goes(doctor?.pay.a ?? 0, doctor?.pay.b ?? 0);
    expect(t.me.offer()?.shop).toBe("Dr. No Questions");
  });

  test("the pig takes your cash by day, also with the police behind you", () => {
    const u = ALL[0] as Unit;
    const t = begin(u);
    t.run(1.6, { push: 1, toward: t.inwards });
    t.goes(across(u, 18), 2.7);
    Object.assign(t.me, { score: 900 });
    expect(t.me.teller()).toBeNull();
    t.town.systems.banks.open = true;
    t.me.law.heat = 3;
    expect(t.me.teller()).toBe(900);
    expect(wanted(actionsOf(t.me))?.label).toBe("Bank $900");
    t.goes(across(u, 24), 11);
    expect(t.me.teller()).toBeNull();
  });
});

describe("a night in there", () => {
  test("they come in as good as new, and the door stays shut until the next day", () => {
    const u = ALL[1] as Unit;
    const t = begin(u);
    t.me.vitals.health = 20;
    t.me.comeHome(u, 3);
    t.run(0.3);
    expect(t.me.inside?.unit.key).toBe(u.key);
    expect(t.me.vitals.health).toBe(100);
    const { a, b } = arrivesAt(u, 3);
    expect(Math.hypot(t.at().a - a, t.at().b - b)).toBeLessThan(0.3);
    t.goes(across(u, 14), 2);
    t.run(1.5, { push: 1, toward: t.inwards + Math.PI });
    expect(t.me.inside?.unit.key).toBe(u.key);
    expect(t.at().b).toBeGreaterThan(0.5);
    expect(t.me.unwanted).toBe("night");
    const [x, y] = denDoor(u, 3);
    t.me.dawn(x, y);
    t.run(0.2);
    expect(t.me.shut).toBeNull();
    expect(t.me.inside).toBeNull();
  });

  test("in the morning they are in there too, and then the door is open (feedback 226)", () => {
    const u = ALL[1] as Unit;
    const t = begin(u);
    t.me.comeHome(u, 0, false);
    t.run(0.3);
    expect(t.me.inside?.unit.key).toBe(u.key);
    expect(t.me.shut).toBeNull();
    t.goes(across(u, 14), 2);
    t.run(1.5, { push: 1, toward: t.inwards + Math.PI });
    expect(t.me.inside).toBeNull();
    expect(t.me.unwanted).toBeNull();
  });

  // An old bug, #666: coming home makes them healthy and leaves `arrested` as it was. Who repairs that changes this test.
  test("who was taken by the police right before the night cannot take a step in the morning (#666)", () => {
    const u = ALL[1] as Unit;
    const morning = (taken: boolean) => {
      const t = begin(u);
      if (taken) t.me.jailed();
      t.run(1);
      t.me.comeHome(u, 0);
      t.run(0.3);
      const [x, y] = denDoor(u, 3);
      t.me.dawn(x, y);
      t.me.comeHome(u, 0, false);
      const { a, b } = t.at();
      t.run(1, { push: 1, toward: t.inwards });
      const walked = Math.hypot(t.at().a - a, t.at().b - b) > 0.5;
      return { walked, arrested: t.me.arrested, down: t.me.hero.down > 0 };
    };
    expect(morning(false)).toEqual({ walked: true, arrested: false, down: false });
    expect(morning(true)).toEqual({ walked: false, arrested: true, down: false });
  });

  test("before the screens they can read how the day went, once there was one", () => {
    const u = ALL[1] as Unit;
    const t = begin(u);
    t.me.comeHome(u, 0);
    t.goes(across(u, 20), 18);
    expect(t.me.canRead()).toBe(false);
    let read = 0;
    t.me.report = () => read++;
    expect(wanted(actionsOf(t.me))?.label).toBe("See how the day went");
    expect(t.me.use()).toBe(true);
    expect(read).toBe(1);
    t.goes(across(u, 20), 10.4);
    expect(t.me.canRead()).toBe(false);
  });
});
