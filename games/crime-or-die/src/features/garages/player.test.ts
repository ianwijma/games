/**
 * Who drives a car with nitro in it, step by step and on paper: what they see of the tank, when it lets go, what stops it, and how it wears
 * off. There are always two cars of the team, with another step in each. On a real street: `tuning.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { driveOf, parked, STEP, speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { badgeOf } from "../../play/garage";
import type { Loose } from "../../play/loose";
import { BOOST, burstOf, PLAIN, type Tune, WILD } from "../../play/tuning";
import type { Wish } from "../../play/wish";
import type { World } from "../../play/world";
import { Nitro } from "./player";
import { FILLS, Tank } from "./rules-tank";

const [SMALL, BIG]: Tune[] = [
  { nitro: 1, tyres: 0 },
  { nitro: 3, tyres: 2 },
] as [Tune, Tune];
const GAS = { gas: 1, brake: 0, hand: false } as Wish;
const PUSHED = { ...GAS, special: true } as Wish;

/** Somebody on foot, and three cars: one of the team with a small tank, one with a big one, and one of somebody else. */
function start() {
  const carOf = (name: string, from: string): Loose =>
    Object.assign(parked(vehicleOf(name), 0, 0, 0), { from, damage: 0, burst: false }) as never;
  const small = carOf("thrumm", badgeOf(0));
  const big = carOf("packhorse", badgeOf(2));
  const plain = carOf("merrow", "");
  const has = new Map([
    [small, SMALL],
    [big, BIG],
  ]);
  const hero: { car: Loose | null } = { car: null };
  const me = { hero, shake: 0, town: { tuneOf: (car: Loose) => has.get(car) ?? PLAIN } };
  const nitro = new Nitro(me as unknown as World);
  /** So many seconds for all tanks, as a step of the player does it. */
  const waits = (seconds: number) => {
    for (const tank of nitro.tanks.values()) tank.step(seconds);
  };
  return { me, hero, nitro, small, big, plain, waits };
}

describe("a tank", () => {
  test("is full again eighteen seconds after a burst began to fill it", () => {
    expect(FILLS).toBe(18);
    const tank = new Tank();
    expect(tank.burst(BIG)).toBe(true);
    expect([tank.left, tank.wait]).toEqual([burstOf(BIG), 18]);
  });

  test("lets go again only when the last bit of both is gone", () => {
    const tank = new Tank();
    Object.assign(tank, { left: 0.5, wait: 0 });
    expect(tank.burst(BIG)).toBe(false);
    Object.assign(tank, { left: 0, wait: 0.5 });
    expect(tank.burst(BIG)).toBe(false);
    expect([tank.left, tank.wait]).toEqual([0, 0.5]);
    tank.step(0.5);
    expect(tank.burst(BIG)).toBe(true);
  });

  test("does not fill while it burns, and neither goes below nothing", () => {
    const tank = new Tank();
    tank.burst(SMALL);
    tank.step(1);
    expect([tank.left, tank.wait]).toEqual([burstOf(SMALL) - 1, 18]);
    expect(tank.full(SMALL)).toBeCloseTo((burstOf(SMALL) - 1) / burstOf(SMALL), 9);
    tank.step(1);
    expect([tank.left, tank.wait]).toEqual([0, 18]);
    tank.step(4.5);
    expect([tank.wait, tank.full(SMALL)]).toEqual([13.5, 0.25]);
    tank.step(20);
    expect([tank.left, tank.wait, tank.full(SMALL)]).toEqual([0, 0, 1]);
  });
});

describe("what they see of it", () => {
  test("on foot and in a car without it there is none", () => {
    const { nitro, hero, plain } = start();
    expect(nitro.nitro).toBeNull();
    nitro.wild = true;
    expect(nitro.nitro).toBeNull();
    nitro.wild = false;
    hero.car = plain;
    expect(nitro.nitro).toBeNull();
  });

  test("each car has a tank of its own, and both fill at the same time", () => {
    const { nitro, hero, small, big, waits } = start();
    hero.car = small;
    expect(nitro.nitro).toEqual({ full: 1, burns: false, wait: 0 });
    expect(nitro.boosts()).toBe(true);
    expect(nitro.nitro).toEqual({ full: 1, burns: true, wait: 18 });
    waits(0.6);
    expect(nitro.nitro).toEqual({ full: 0.5, burns: true, wait: 18 });
    // Into the other one: nothing was taken out of that.
    hero.car = big;
    expect(nitro.nitro).toEqual({ full: 1, burns: false, wait: 0 });
    waits(0.6);
    expect(nitro.boosts()).toBe(true);
    expect([...nitro.tanks.keys()]).toEqual(["own:0", "own:2"]);
    waits(0.5);
    expect(nitro.nitro?.full).toBeCloseTo(2.1 / 2.6, 9);
    // And the first one went on filling: seventeen and a half seconds is eighteen on the button.
    hero.car = small;
    expect(nitro.nitro).toEqual({ full: 1 - 17.5 / 18, burns: false, wait: 18 });
    waits(1.3);
    expect(nitro.nitro?.wait).toBe(17);
  });

  test("with the cheat it is always full, and burns only in the car that burns", () => {
    const { nitro, hero, small, big, plain } = start();
    nitro.wild = true;
    for (const car of [plain, small, big]) {
      hero.car = car;
      expect(nitro.nitro).toEqual({ full: 1, burns: false, wait: 0 });
    }
    nitro.burns(small, PUSHED);
    expect(nitro.nitro).toEqual({ full: 1, burns: false, wait: 0 });
    hero.car = small;
    expect(nitro.nitro).toEqual({ full: 1, burns: true, wait: 0 });
  });
});

describe("the button", () => {
  test("does nothing on foot, in a wreck, on flat tyres and without a tank", () => {
    const { nitro, hero, small, plain } = start();
    for (const wild of [false, true]) {
      nitro.wild = wild;
      hero.car = null;
      expect(nitro.boosts(), "on foot").toBe(false);
      hero.car = small;
      small.damage = 100;
      expect(nitro.boosts(), "a wreck").toBe(false);
      Object.assign(small, { damage: 0, flat: true });
      expect(nitro.boosts(), "flat").toBe(false);
      small.flat = false;
    }
    hero.car = plain;
    expect(nitro.boosts(), "the cheat").toBe(true);
    nitro.wild = false;
    expect(nitro.boosts(), "no tank").toBe(false);
    // Nothing of that took anything out of the tank, and a car that only just drives has all of it.
    hero.car = small;
    small.damage = 99.9;
    expect(nitro.boosts()).toBe(true);
    expect(nitro.boosts(), "twice").toBe(false);
  });
});

describe("in a step", () => {
  test("only the car whose tank burns is pushed, and everybody hears which one that is", () => {
    const { nitro, me, hero, small, big, plain } = start();
    hero.car = big;
    expect(nitro.burns(big, PUSHED)).toBeNull();
    nitro.boosts();
    expect([nitro.burns(small, GAS), nitro.burns(plain, GAS)]).toEqual([null, null]);
    expect([me.shake, nitro.lit, small.burst, plain.burst]).toEqual([0, null, false, false]);
    // It goes on by itself, without the button.
    expect(nitro.burns(big, GAS)).toBe(BOOST);
    expect([me.shake, nitro.lit, big.burst]).toEqual([0.05, big, true]);
    // A picture that shakes more already goes on doing that.
    me.shake = 0.3;
    nitro.burns(big, GAS);
    expect(me.shake).toBe(0.3);
  });

  test("the last bit still pushes, and after that nothing does", () => {
    const { nitro, hero, small, waits } = start();
    hero.car = small;
    nitro.boosts();
    waits(burstOf(SMALL) - 0.1);
    expect(nitro.burns(small, GAS)).toBe(BOOST);
    waits(0.2);
    expect(nitro.burns(small, GAS)).toBeNull();
  });

  const STOPS: [string, Partial<Wish>, Partial<Loose>][] = [
    ["a bit of the brake", { brake: 0.1 }, {}],
    ["the handbrake", { hand: true }, {}],
    ["a wreck", {}, { damage: 100 }],
    ["backwards", {}, { back: true }],
  ];
  test.each(STOPS)("%s stops it, and the rest of that burst is gone", (_, wish, own) => {
    const { nitro, me, hero, small, big } = start();
    hero.car = big;
    nitro.boosts();
    hero.car = small;
    nitro.boosts();
    Object.assign(small, own);
    expect(nitro.burns(small, { ...PUSHED, ...wish })).toBeNull();
    expect([me.shake, nitro.lit, small.burst]).toEqual([0, null, false]);
    expect(nitro.tanks.get("own:0")).toMatchObject({ left: 0, wait: 18 });
    // The other car is not stopped by that.
    expect(nitro.tanks.get("own:2")).toMatchObject({ left: burstOf(BIG), wait: 18 });
    // With the cheat the same stops it, and nothing else.
    nitro.wild = true;
    expect(nitro.burns(small, { ...PUSHED, ...wish })).toBeNull();
    Object.assign(small, { damage: 0, back: false });
    expect(nitro.burns(small, PUSHED)).toBe(WILD);
  });

  test("with the cheat it burns for as long as they hold the button, and takes nothing out of the tank", () => {
    const { nitro, me, hero, small, plain } = start();
    nitro.wild = true;
    hero.car = plain;
    expect([nitro.burns(plain, GAS), plain.burst]).toEqual([null, false]);
    expect([nitro.burns(plain, PUSHED), plain.burst]).toEqual([WILD, true]);
    expect([nitro.lit, me.shake]).toEqual([plain, 0.05]);
    hero.car = small;
    nitro.burns(small, PUSHED);
    nitro.wild = false;
    expect(nitro.nitro).toMatchObject({ full: 1, wait: 0 });
  });
});

test("what it gave wears off in every step, down to what each car can do and no further", () => {
  const { nitro, small, big } = start();
  for (const car of [small, big]) {
    const { top } = driveOf(car);
    /** At this speed, at a slant. */
    const at = (v: number) => {
      Object.assign(car, { vx: v * 0.6, vy: v * -0.8 });
      nitro.fades(car);
      return speedOf(car);
    };
    expect(at(top + 8)).toBeCloseTo(top + 8 - 5 * STEP, 9);
    // It still goes the same way.
    expect(car.vy / car.vx).toBeCloseTo(-0.8 / 0.6, 9);
    expect(at(top + 0.01)).toBeCloseTo(top, 9);
    for (const v of [top * 0.999, 3, 0]) expect(at(v)).toBeCloseTo(v, 9);
  }
  expect(driveOf(small).top).not.toBe(driveOf(big).top);
});
