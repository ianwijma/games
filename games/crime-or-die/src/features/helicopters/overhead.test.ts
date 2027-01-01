/**
 * What the town has to do with a helicopter: what a shot at it does, and whom a bullet out of that of the army hits. Everything stands right
 * before or right behind the point where it begins to count.
 */
import { expect, test, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { numberOfArm } from "../../people/arms";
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
    town.launch(me, numberOfArm("rocket"), from, 20);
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
