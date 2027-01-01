/** Drivers whose car is hit or shot at do not all do the same (feedback 205). */
import { describe, expect, test, vi } from "vitest";
import { speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CREW, FOLK, lookOf } from "../people/folk";
import type { Look } from "../people/look";
import { type Temper, type Tool, temperOf, toolOf } from "../people/temper";
import type { Loose } from "./loose";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";
import type { Vessel } from "./vessel";

vi.setConfig({ testTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const PASSER = FOLK.find((k) => k.name === "walker") as (typeof FOLK)[number];
/** Somebody who is like that, with this on them. */
function whoIs(temper: Temper, tool: Tool = "fists"): Look {
  for (let k = 0; k < 256; k++) {
    const look = { ...lookOf(PASSER, 5), dice: k / 255 };
    if (temperOf(look) === temper && toolOf(look) === tool) return look;
  }
  throw new Error(`Nobody ${temper} with ${tool}`);
}
/** The player in a car, and a car of somebody else before them, with this one at the wheel. */
function start(look: Look, passengers = 0) {
  const all = policeTown(city, HERE);
  const { town, seat } = all;
  town.police.strength = "off";
  const own = seat();
  const other = town.free(
    vehicleOf("merrow"),
    [60, 90, 200],
    0.4,
    HERE.x + own.long + 0.6,
    HERE.y,
    0,
  );
  const more = Array.from({ length: passengers }, (_, k) => lookOf(CREW.driver, k));
  Object.assign(other, { aboard: [look, ...more], driven: true, from: "body:1" });
  /** Drives into its tail, so hard. */
  const bump = (v: number) => {
    Object.assign(own, { x: other.x - own.long + 0.05, y: other.y, dir: 0, vx: v, vy: 0 });
    town.meet(own, other, () => {});
  };
  const mood = () => town.systems.drivers.moodOf(other);
  return { ...all, own, other, bump, mood };
}
const between = (a: Loose, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("when you drive into them", () => {
  test("somebody who scares easily races off, and is gone after a while", () => {
    const { other, bump, mood, run, town } = start(whoIs("runs"), 1);
    // The dice for getting out instead.
    vi.spyOn(town.systems.drivers as unknown as { roll: () => number }, "roll").mockReturnValue(
      0.9,
    );
    bump(7);
    expect(mood()).toBe("races");
    let most = 0;
    run(6, {}, () => {
      most = Math.max(most, speedOf(other));
    });
    expect(most).toBeGreaterThan(11);
    expect(between(other, HERE)).toBeGreaterThan(30);
    // Nobody got out on the way.
    expect(other.aboard).toHaveLength(2);
    run(40);
    expect(town.loose).not.toContain(other);
  });

  test("somebody stunned sits there for some seconds, and then drives on by themselves", () => {
    const { other, bump, mood, run } = start(whoIs("stares"));
    bump(6);
    expect(mood()).toBe("stays");
    run(3);
    expect(speedOf(other)).toBeLessThan(1);
    expect(other.driven).toBe(true);
    run(6);
    expect(mood()).toBe("drives");
    run(4);
    expect(speedOf(other)).toBeGreaterThan(4);
  });

  test("somebody angry gets out and beats your car, until you drive off", () => {
    const { own, bump, run, until, flow, other } = start(whoIs("fights", "bat"));
    bump(6);
    const angry = () => flow.people.walkers.find((w) => w.state === "fight");
    expect(until(6, () => angry() !== undefined)).toBeLessThan(6);
    expect(other.driven).toBe(false);
    const before = own.damage;
    run(6);
    expect(own.damage).toBeGreaterThan(before + 5);
    expect(own.damage).toBeLessThanOrEqual(70);
    // Whoever drives off leaves them behind.
    own.x += 30;
    own.vx = 9;
    run(1);
    expect(angry()).toBeUndefined();
  });

  test("a knife goes into a tyre", () => {
    const { own, bump, until } = start(whoIs("fights", "knife"));
    bump(6);
    expect(until(9, () => own.flat)).toBeLessThan(9);
  });

  test("whoever gets out of the car themselves has the fight instead of the car", () => {
    const { me, hero, own, bump, until, run } = start(whoIs("fights"));
    bump(6);
    run(2.5);
    Object.assign(hero, { car: null, x: own.x, y: own.y + 2.2 });
    const damage = own.damage;
    expect(until(8, () => me.vitals.health < 100)).toBeLessThan(8);
    expect(own.damage).toBeCloseTo(damage, 0);
  });

  test("a nudge costs them a moment, and pushing on makes them do something", () => {
    const { bump, mood, run } = start(whoIs("runs"));
    bump(1.2);
    expect(mood()).toBe("stays");
    run(1);
    expect(mood()).toBe("stays");
    run(2);
    expect(mood()).toBe("drives");
    bump(1.6);
    run(0.2);
    expect(mood()).not.toBe("stays");
  });

  test("out of a car that is nearly a wreck everybody runs, as before", () => {
    const { other, bump, mood, run, flow } = start(whoIs("runs"), 1);
    other.damage = 70;
    bump(6);
    run(3);
    expect(mood()).toBeNull();
    expect(other.driven).toBe(false);
    expect(flow.people.walkers.length).toBeGreaterThan(0);
  });
});

describe("when you shoot at them", () => {
  const shoots = (armed: boolean) => {
    const all = start(whoIs("runs"));
    const { me, town, other } = all;
    vi.spyOn(town.systems.drivers as unknown as { roll: () => number }, "roll").mockReturnValue(
      armed ? 0 : 0.9,
    );
    me.fight.give("pistol");
    me.fight.take(2);
    town.dent(other, 6, 2, 0, me);
    return all;
  };
  test("nearly everybody races off", () => {
    const { mood, run, other } = shoots(false);
    expect(mood()).toBe("races");
    run(4);
    expect(between(other, HERE)).toBeGreaterThan(20);
  });

  test("one in so many has a gun too, gets out and shoots back", () => {
    const { mood, run, town, own } = shoots(true);
    expect(mood()).toBe("gets out");
    const fired = vi.spyOn(town, "shootsAt");
    run(8);
    expect(fired.mock.calls.length).toBeGreaterThan(1);
    expect(own.damage).toBeGreaterThan(0);
  });
});

test("you can still pull somebody out who sits there stunned", () => {
  const { me, hero, own, other, bump, mood, run, town } = start(whoIs("stares"));
  bump(5);
  run(1);
  Object.assign(hero, { car: null, x: other.x, y: other.y - 1.7 });
  own.x -= 30;
  town.board(me, other);
  hero.car = other;
  run(0.3);
  expect(mood()).toBeNull();
  expect(other.driven).toBe(false);
});

test("on a ferry there is nowhere to drive to: they get out, but not for a nudge", () => {
  const { other, bump, me, mood, town } = start(whoIs("runs"));
  const on = vi.spyOn(town.systems.ships, "onFerry").mockReturnValue({} as Vessel);
  bump(1.2);
  expect(on).toHaveBeenCalled();
  expect([mood(), other.scared]).toEqual([null, false]);
  // A shot is enough, however little it does.
  town.systems.drivers.upset(other, me, 0, true);
  expect([mood(), other.scared]).toEqual([null, true]);
  other.scared = false;
  bump(7);
  expect([mood(), other.scared]).toEqual([null, true]);
});

test("a bus still lets everybody out, and the police are nobody's driver", () => {
  const { town, me } = start(whoIs("runs"));
  const bus = town.free(vehicleOf("citybus"), [200, 60, 60], 0.4, HERE.x + 40, HERE.y, 0);
  Object.assign(bus, { aboard: [whoIs("runs")], driven: true });
  town.systems.drivers.upset(bus, me, 6, false);
  expect(town.systems.drivers.has(bus)).toBe(false);
});
