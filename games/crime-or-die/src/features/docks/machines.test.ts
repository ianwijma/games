import { beforeEach, describe, expect, it, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Loose } from "../../play/loose";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import type { Machine } from "../../traffic/atwork";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity(defaults());
const STILL: Wish = { ...HANDS_OFF, run: false };
const diceOf = (spot: number) => ((spot * 37) % 101) / 101;
let world: World;
let now = 500;

function go(seconds: number, wish: Partial<Wish> = {}) {
  for (let t = 0; t < seconds; t += STEP) {
    now += STEP;
    const { x, y } = world.focus();
    world.flow.advance(now, { x0: x - 40, y0: y - 40, x1: x + 40, y1: y + 40 });
    world.step({ ...STILL, ...wish });
  }
}
const flow = new Flow(city);
const { machines } = flow.works;
const near = (m: Machine, a: number, b: number) =>
  [m.x + a * m.dx - b * m.dy, m.y + a * m.dy + b * m.dx] as const;
/** Somebody new, exactly there. */
function enter(x: number, y: number) {
  world = new World(flow, x, y, parkedIn, diceOf);
  Object.assign(world.hero, { x, y });
}
function spawn(name: string, x: number, y: number): Loose {
  const own = world.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, 0);
  own.driven = false;
  return own;
}
const car = (x: number, y: number) => spawn("tamsin", x, y);
const to = (x: number, y: number) => {
  const at = world.focus();
  const far = Math.hypot(x - at.x, y - at.y);
  return { toward: Math.atan2(y - at.y, x - at.x), push: Math.min(1, far / 3) };
};
function reach(x: number, y: number) {
  for (let k = 0; k < 400 && Math.hypot(world.focus().x - x, world.focus().y - y) > 0.4; k++) {
    go(0.05, to(x, y));
  }
  go(0.8);
}

beforeEach(() => {
  flow.restart();
  flow.works.mine.clear();
  now = 500;
});

describe("working a crane yourself", () => {
  // One with room round it.
  const crane = machines.filter((m) => m.what === "crane")[20] as Machine;

  it("begins where the hook hangs, and goes on by itself a while after you left", () => {
    enter(...near(crane, 0, 3.4));
    go(0.1);
    expect(world.crane()?.label).toBe("tower crane");
    const before = flow.works.hookOf(crane, flow.time);
    expect(world.use()).toBe(true);
    expect(world.machines.run?.hook.turn).toBeCloseTo(before.turn, 3);
    go(4, { toward: 1, push: 1 });
    const own = flow.works.hookOf(crane, flow.time);
    expect(own.out).toBeGreaterThanOrEqual(5);
    expect(own.out).toBeLessThanOrEqual(39);
    world.use();
    expect(world.machines.run).toBeNull();
    let was = flow.works.hookOf(crane, now);
    for (let t = now; t < now + 40; t += 0.1) {
      const h = flow.works.hookOf(crane, t);
      expect(Math.abs(h.high - was.high)).toBeLessThan(1);
      expect(Math.abs(h.out - was.out)).toBeLessThan(1);
      was = h;
    }
    expect(flow.works.mine.size).toBe(0);
  });

  it("lifts a car, carries it, and drops it so that it is a wreck", () => {
    enter(...near(crane, 0, 3.4));
    go(0.1);
    world.use();
    const [x, y] = near(crane, 9, 9);
    const own = car(x, y);
    reach(x, y);
    go(4, { hand: true });
    expect(world.machines.holds).toBe(own);
    expect(world.special()).toBe("Let go");
    go(4);
    expect(own.h).toBeGreaterThan(9);
    const [tx, ty] = near(crane, 14, -3);
    reach(tx, ty);
    expect(Math.hypot(own.x - tx, own.y - ty)).toBeLessThan(1.5);
    go(0.1, { special: true });
    expect(world.machines.holds).toBeNull();
    go(2.5);
    expect(own.h).toBeLessThan(0.3);
    expect(own.damage).toBeGreaterThan(30);
  });

  it("puts a car down gently when you lower it first", () => {
    enter(...near(crane, 0, 3.4));
    go(0.1);
    world.use();
    const [x, y] = near(crane, 9, 9);
    const own = car(x, y);
    reach(x, y);
    go(4, { hand: true });
    go(3);
    go(5, { hand: true });
    go(0.1, { hand: true, special: true });
    go(1);
    expect(own.damage).toBeLessThan(2);
  });
});

describe("containers", () => {
  it("come loose from the top of a pile, and crush what they fall on", () => {
    const crane = machines.find((m) => m.what === "gantry" && m.job === "import") as Machine;
    enter(...near(crane, 8, 9.5));
    go(0.2);
    expect(world.crane()?.label).toBe("harbour crane");
    world.use();
    const [x, y] = near(crane, 14, 0);
    const box = spawn("steelbox1", x, y);
    // Nobody drives off in one.
    expect(world.within()).toBeNull();
    reach(x, y);
    go(4, { hand: true });
    expect(world.machines.holds).toBe(box);
    go(4);
    const [cx, cy] = near(crane, 2, 0);
    reach(cx, cy);
    const own = car(cx, cy);
    go(0.1, { special: true });
    go(2);
    expect(box.damage).toBe(0);
    expect(own.damage).toBeGreaterThan(60);
  });
});

describe("a forklift and a digger", () => {
  const free = [-1100, 1521] as const;
  it("lift what stands before them, and swing", () => {
    enter(...free);
    go(0.1);
    const { x, y } = world.hero;
    const fork = spawn("prongs", x, y);
    world.hero.car = fork;
    go(0.1);
    const own = car(x + 3.4, y);
    own.dir = Math.PI / 2;
    expect(world.special()).toBe("Lift");
    go(0.1, { special: true });
    go(1.5);
    expect(world.machines.holds).toBe(own);
    expect(own.h).toBeGreaterThan(0.8);
    const before = own.y + own.x;
    go(2, { gas: 1 });
    expect(own.x + own.y - before).toBeGreaterThan(2);
    go(0.1, { special: true });
    go(1);
    expect(world.machines.holds).toBeNull();
    expect(own.h).toBeLessThan(0.2);

    const digger = spawn("moleclaw", fork.x, fork.y - 9);
    world.hero.car = digger;
    go(0.1);
    const other = car(digger.x + 1, digger.y - 5);
    expect(world.special()).toBe("Swing");
    go(0.1, { special: true });
    go(1.6);
    expect(other.damage).toBeGreaterThan(3);
    expect(digger.arm).toBeUndefined();
  });
});
