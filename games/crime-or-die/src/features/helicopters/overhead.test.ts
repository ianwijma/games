/**
 * What the town has to do with a helicopter: what a shot at it does, and whom a bullet out of that of the army hits. Everything stands right
 * before or right behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { ARMS, type Arm, type Gun, numberOfArm } from "../../people/arms";
import { CREW, lookOf } from "../../people/folk";
import type { Loose } from "../../play/loose";
import type { Muzzle } from "../../play/muzzle";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import type { Flying } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];

/** Nothing hangs over anybody, unless a test says so. */
function start() {
  const all = policeTown(city, HERE);
  const { town, me } = all;
  const { helicopters } = town.systems;
  Object.assign(me.hero, { x: HERE.x, y: HERE.y, h: 0, car: null });
  vi.spyOn(town.floors, "covered").mockReturnValue(false);
  me.near.kerbs.length = 0;
  const make = (name: string, more: Partial<Loose> = {}) => {
    const car = town.free(vehicleOf(name), RED, 0.5, HERE.x, HERE.y, 0);
    return Object.assign(car, { driven: false }, more);
  };
  return { ...all, helicopters, make };
}

test("a shot at the helicopter shows where it is, and not when there is none or when it falls", () => {
  const { town, me, police, helicopters } = start();
  const hit = vi.spyOn(police.chopper, "hit").mockImplementation(() => {});
  const show = vi.spyOn(town, "show");
  helicopters.hit(5, me);
  const air = { x: HERE.x + 3, y: HERE.y + 4, h: 9, falls: false } as Flying;
  police.chopper.flying = air;
  expect(helicopters.flying).toBe(air);
  air.falls = true;
  helicopters.hit(5, me);
  expect([hit.mock.calls, show.mock.calls]).toEqual([[], []]);
  air.falls = false;
  helicopters.hit(5, me);
  expect(show).toHaveBeenCalledWith({ kind: "glass", x: air.x, y: air.y, h: 9, size: 1 });
  expect(hit).toHaveBeenCalledWith(5, me);
});

test("a bullet and a rocket meet it up to 1.9 metres from its middle", () => {
  const meets = (dy: number) => {
    const { town, me, helicopters } = start();
    const air = { x: HERE.x + 6, y: HERE.y + dy, h: 9, falls: false } as Flying;
    vi.spyOn(helicopters, "flying", "get").mockReturnValue(air);
    const from = { x: HERE.x, y: HERE.y, h: 0, dir: 0 };
    const fight = me.fight as unknown as { upTo(from: Muzzle, reach: number): number | null };
    const hit = vi.spyOn(helicopters, "hit").mockImplementation(() => {});
    town.systems.shells.shoots(me, numberOfArm("rocket"), from, 20);
    for (let k = 0; k < 90; k++) town.systems.shells.step();
    return [fight.upTo(from, 20) !== null, hit.mock.calls.length];
  };
  expect([meets(1.85), meets(-1.85)]).toEqual([
    [true, 1],
    [true, 1],
  ]);
  expect([meets(1.95), meets(-1.95)]).toEqual([
    [false, 0],
    [false, 0],
  ]);
});

/** One over the town, so many metres ahead of who plays, and what hits it. */
function over(x: number, falls = false) {
  const own = start();
  const air = { x: HERE.x + x, y: HERE.y, h: 9, falls } as Flying;
  vi.spyOn(own.helicopters, "flying", "get").mockReturnValue(air);
  const hit = vi.spyOn(own.helicopters, "hit").mockImplementation(() => {});
  return { ...own, hit };
}
const AHEAD: Muzzle = { x: HERE.x, y: HERE.y, h: 0, dir: 0 };

test("one that falls stops no bullet, and nobody who aims gets help with it", () => {
  const sees = (falls: boolean) => {
    const { me } = over(6, falls);
    me.finds("smg");
    me.fight.take(numberOfArm("smg"));
    const fight = me.fight as unknown as {
      targets(reach: number): { far: number }[];
      upTo(from: Muzzle, reach: number): number | null;
    };
    return [fight.targets(20).map(({ far }) => far), fight.upTo(AHEAD, 20) !== null];
  };
  expect(sees(false)).toEqual([[6], true]);
  expect(sees(true)).toEqual([[], false]);
});

test("every pellet of a shotgun counts", () => {
  const { me, hit } = over(3);
  const shotgun = ARMS[numberOfArm("shotgun")];
  if (!shotgun?.gun) throw new Error("no shotgun");
  const fight = me.fight as unknown as { shoot(arm: Arm, gun: Gun, dir: number): void };
  fight.shoot(shotgun, shotgun.gun, 0);
  expect(shotgun.gun.pellets).toBeGreaterThan(1);
  expect(hit.mock.calls.map(([much]) => much)).toEqual([shotgun.gun.pellets * shotgun.car]);
});

test("a rocket in a shop stays in there", () => {
  const lands = (shop: number) => {
    const { town, me, hit } = over(6);
    const boom = vi.spyOn(town, "boom").mockImplementation(() => {});
    const { shells } = town.systems;
    shells.launch(me, numberOfArm("rocket"), AHEAD, 12, me.near, shop);
    for (let k = 0; k < 90; k++) shells.step();
    return [hit.mock.calls.length, boom.mock.calls.map(([x, , , where]) => [x - HERE.x, where])];
  };
  expect(lands(0)).toEqual([1, []]);
  expect(lands(7)).toEqual([0, [[12, 7]]]);
});

test("a rocket of who plays goes over what stands in the street, and one of the army does not", () => {
  /** How often it hit the helicopter, and after how many metres it came down. `where`: that of a car on its way. */
  const goes = (whose: "theirs" | "the army's", where: number | null) => {
    const { town, me, make, hit } = over(14);
    if (where !== null) make("merrow", { x: HERE.x + where });
    // That of the army hits whoever plays, so they step aside.
    Object.assign(me.hero, { y: HERE.y + 40 });
    const burst = vi.spyOn(town, "burst").mockImplementation(() => {});
    const { shells } = town.systems;
    if (whose === "theirs") shells.shoots(me, numberOfArm("rocket"), AHEAD, 20);
    else town.bombards(me, numberOfArm("rocket"), AHEAD, 20);
    for (let k = 0; k < 90; k++) shells.step();
    return [hit.mock.calls.length, burst.mock.calls.map(([at]) => Math.round(at.x - HERE.x))];
  };
  expect(goes("theirs", 6)).toEqual([1, []]);
  const [hits, [far = 0]] = goes("the army's", 6) as [number, number[]];
  expect(hits).toBe(0);
  expect(far).toBeGreaterThan(2);
  expect(far).toBeLessThan(6);
  // With nothing in its way it flies on below it: that one is their own.
  expect(goes("the army's", null)).toEqual([0, [20]]);
});

test("its bullet hits a player who is close enough, outside, and in the open", () => {
  const { town, me, helicopters } = start();
  const mugged = vi.spyOn(me, "mugged").mockImplementation(() => {});
  const hits = (dx = 0) => {
    mugged.mockClear();
    helicopters.rains(HERE.x + dx, HERE.y);
    return mugged.mock.calls;
  };
  expect(hits(0.85)).toEqual([[3, 0, 0, "army"]]);
  expect(hits(0.95)).toEqual([]);
  const covered = vi.spyOn(town, "covered").mockReturnValue(true);
  me.hero.h = 2;
  expect(hits()).toEqual([]);
  expect(covered).toHaveBeenLastCalledWith(me, HERE.x, HERE.y, 2);
  covered.mockReturnValue(false);
  for (const [what, is] of [
    ["shop", 7],
    ["away", true],
    ["gone", true],
  ] as const) {
    const getter = vi.spyOn(me, what as "away", "get").mockReturnValue(is as true);
    expect(hits(), what).toEqual([]);
    getter.mockRestore();
  }
  expect(hits()).toHaveLength(1);
});

test("and the car of a player once, however many sit in it, and as much as its steel lets through", () => {
  const { town, me, helicopters, make } = start();
  const flash = vi.spyOn(town, "flash");
  const mugged = vi.spyOn(me, "mugged").mockImplementation(() => {});
  const hits = (car: Loose, dx: number) => {
    me.hero.car = car;
    const before = car.damage;
    helicopters.rains(car.x + dx, car.y);
    return car.damage - before;
  };
  const car = make("merrow");
  const half = car.long / 2;
  expect([hits(car, half + 0.15), hits(car, half + 0.25)]).toEqual([3, 0]);
  expect(flash.mock.calls).toEqual([["glass", car.x + half + 0.15, car.y]]);
  town.guests.push(me);
  expect(hits(car, 0)).toBe(3);
  town.guests.pop();
  expect(hits(make("army-tank"), 0)).toBeCloseTo(0.09, 6);
  expect(hits(make("merrow", { damage: 99 }), 0)).toBe(1);
  // Nobody in a car feels it themselves, and a car without a player is not hit.
  expect(mugged).not.toHaveBeenCalled();
  const empty = make("merrow");
  me.hero.car = null;
  helicopters.rains(empty.x, empty.y);
  expect(empty.damage).toBe(0);
});

test("and who walks there, but nobody inside and no soldier", () => {
  const { town, flow, helicopters } = start();
  const punch = vi.spyOn(town, "punch").mockReturnValue(true);
  const walker = (kind: keyof typeof CREW, dx: number) => {
    const w = flow.people.join(HERE.x + 30 + dx, HERE.y, lookOf(CREW[kind], 7));
    if (!w) throw new Error("no street");
    return w;
  };
  const near = walker("driver", 0.85);
  walker("driver", 0.95);
  walker("soldier", 0);
  walker("driver", 0).indoors = {} as never;
  helicopters.rains(HERE.x + 30, HERE.y);
  expect(punch.mock.calls).toEqual([[near, 50, 0, 0, null, true]]);
});
