/**
 * A crane and a forklift, step by step: how close somebody has to stand, how fast and how far the hook goes, what it takes and how that
 * hangs. All on paper, so there is no city and everything is exactly where it just counts. The same in the real city: `machines.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { type Vehicle, vehicleOf } from "../../drive/vehicles";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { World } from "../../play/world";
import type { Hook, Machine } from "../../traffic/atwork";
import { lowers, Machines, type Yard, yardOf } from "./player";

/** The way every machine here stands: not along the map, so nobody can forget to turn. */
const [DX, DY] = [0.6, 0.8];
const WAY = Math.atan2(DY, DX);
const AT = { x: 100, y: 50 };
const machine = (what: Machine["what"], more: Partial<Machine> = {}): Machine => ({
  ...{ key: `spot:1:${what}`, what, ...AT, dx: DX, dy: DY, floor: 0, dice: 0, phase: 0 },
  ...{ job: "alone", seed: 0, grab: false },
  ...more,
});
/** So many metres ahead of a machine, and to its side. */
const beside = (a: number, b: number) => [AT.x + a * DX - b * DY, AT.y + a * DY + b * DX] as const;

const ME = { name: "me" } as unknown as Guest;
function paper(...all: Machine[]) {
  const hook: Hook = { turn: 0.3, out: 20, high: 12, load: 0.5 };
  const mine: Yard["works"]["mine"] = new Map();
  const near = vi.fn((..._box: number[]) => ({ machines: all, crew: [] }));
  const hookOf = vi.fn((_m: Machine, _now: number) => hook);
  const loose: Loose[] = [];
  const free = vi.fn((_x: number, _y: number, _h: number): Loose | null => null);
  const ground = vi.fn((_x: number, _y: number) => 0);
  const own = {
    works: { mine, near, hookOf } as unknown as Yard["works"],
    ...{ time: () => 77, loose: () => loose, free, ground, by: ME },
  };
  const machines = new Machines(own);
  /** In this crane, with its hook there. */
  const works = (what: "crane" | "gantry", at: Partial<Hook> = {}) => {
    machines.start(machine(what));
    const { run } = machines;
    if (!run) throw new Error("Nobody works it");
    Object.assign(run.hook, at);
    return run;
  };
  const steps = (many: number, way: number, push: number, lower = false) => {
    for (let k = 0; k < many; k++) {
      machines.step(Math.cos(way), Math.sin(way), push, lower);
    }
  };
  const puts = (name: string, x: number, y: number, more: Partial<Loose> = {}): Loose => {
    const vehicle: Vehicle = vehicleOf(name);
    const { long, wide, high } = vehicle;
    const still = {
      vx: 1,
      vy: 2,
      vh: 3,
      spin: 4,
      idle: 5,
      h: 0,
      dir: 0,
      mass: 1500,
      trailer: null,
    };
    const car = { vehicle, long, wide, high, x, y, ...still, by: null, ...more };
    loose.push(car as unknown as Loose);
    return car as unknown as Loose;
  };
  return { machines, mine, near, hook, hookOf, loose, free, ground, works, steps, puts };
}

test("what somebody lends to it: no car that somebody drives or holds, and the ground half a metre up at most", () => {
  const [free, driven, held] = ["free", "driven", "held"].map((name) => ({ name }));
  const at = vi.fn((..._spot: number[]): { z: number } | null => ({ z: 3 }));
  const liftable = vi.fn(() => free);
  const flow = { works: {}, time: 50 };
  const town = {
    ...{ flow, loose: [driven, free, held], floors: { at }, systems: { docks: { liftable } } },
    driverOf: (c: unknown) => (c === driven ? ME : null),
    isHeld: (c: unknown) => c === held,
  };
  const me = { town } as unknown as World;
  const yard = yardOf(me);
  expect(yard.loose()).toEqual([free]);
  expect([yard.works, yard.by]).toEqual([flow.works, me]);
  // It asks for the time, and does not keep it.
  flow.time = 51;
  expect(yard.time()).toBe(51);
  expect(yard.free(1, 2, 3)).toBe(free);
  expect(liftable.mock.calls).toEqual([[1, 2, 3]]);
  expect(yard.ground(4, 5)).toBe(3);
  expect(at.mock.calls).toEqual([[4, 5, 0.5]]);
  at.mockReturnValue(null);
  expect(yard.ground(4, 5)).toBe(0);
});

describe("climbing into a crane", () => {
  const label = (m: Machine, a: number, b: number) =>
    paper(m).machines.near(...beside(a, b))?.label ?? null;

  test("a tower crane from every side of its mast", () => {
    const crane = machine("crane");
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [DX, DY],
    ] as const) {
      expect(label(crane, a * 4.75, b * 4.75)).toBe("tower crane");
      expect(label(crane, a * 4.85, b * 4.85)).toBeNull();
    }
  });

  test("a harbour crane up each of its four legs, and not from in between", () => {
    const crane = machine("gantry");
    for (const [a, b] of [
      [8, 8],
      [-8, 8],
      [8, -8],
      [-8, -8],
    ] as const) {
      expect(label(crane, a, b)).toBe("harbour crane");
      expect(label(crane, a + 2.15, b)).toBe("harbour crane");
      expect(label(crane, a, b - 2.15)).toBe("harbour crane");
      expect(label(crane, a + 2.25, b)).toBeNull();
      expect(label(crane, a, b - 2.25)).toBeNull();
    }
    expect(label(crane, 0, 0)).toBeNull();
  });

  test("nothing else that is at work, and not deep in a quarry", () => {
    expect(label(machine("digger"), 0, 3)).toBeNull();
    expect(label(machine("crane", { floor: -1 }), 0, 3)).toBe("tower crane");
    expect(label(machine("crane", { floor: -1.1 }), 0, 3)).toBeNull();
  });

  test("it looks 14 metres round them, and passes by what somebody sits in", () => {
    const [first, second] = [machine("crane", { key: "a" }), machine("crane", { key: "b" })];
    const { machines, mine, near, hook } = paper(machine("digger"), first, second);
    const [x, y] = beside(0, 3);
    expect(paper().machines.near(x, y)).toBeNull();
    expect(machines.near(x, y)?.machine).toBe(first);
    expect(near.mock.calls).toEqual([[x - 14, y - 14, x + 14, y + 14]]);
    mine.set("a", { hook, left: null });
    expect(machines.near(x, y)?.machine).toBe(second);
    // Whoever had it is gone.
    mine.set("a", { hook, left: 0 });
    expect(machines.near(x, y)?.machine).toBe(first);
  });
});

describe("in and out of it", () => {
  test("it begins with the hook where that hangs by itself, and with nothing on it", () => {
    const { machines, mine, hook, hookOf } = paper();
    const own = machine("crane");
    machines.start(own);
    expect(hookOf.mock.calls).toEqual([[own, 77]]);
    expect(machines.run).toEqual({ machine: own, hook: { ...hook, load: null }, vx: 0, vy: 0 });
    // Where it hangs for everybody is what they move.
    expect(mine.get(own.key)?.hook).toBe(machines.run?.hook);
    expect(mine.get(own.key)?.left).toBeNull();
    expect(hook.load).toBe(0.5);
  });

  test("what hangs on it goes on as it swung when they climb down", () => {
    const { machines, mine, works, puts } = paper();
    const run = works("crane");
    const load = puts("tamsin", 0, 0);
    Object.assign(run, { vx: 6, vy: 7 });
    machines.holds = load;
    machines.stop();
    expect(load).toMatchObject({ vx: 6, vy: 7, vh: 0 });
    expect([machines.holds, machines.run]).toEqual([null, null]);
    expect(mine.get(run.machine.key)).toEqual({ hook: run.hook, left: 77 });
  });

  test("with nothing on it there is nothing to let go of", () => {
    const { machines, works } = paper();
    works("crane");
    expect(machines.letGo()).toBeNull();
    machines.stop();
    expect([machines.holds, machines.run]).toEqual([null, null]);
  });

  test("out of nothing nobody climbs, and what lies on their forks stays there", () => {
    const { machines, mine, puts } = paper();
    machines.holds = puts("tamsin", 0, 0);
    machines.stop();
    expect(machines.holds).not.toBeNull();
    expect(mine.size).toBe(0);
  });

  test("the button lets go, and says what fell", () => {
    const { machines, works, puts } = paper();
    expect(machines.letGo()).toBeNull();
    const load = puts("tamsin", 0, 0);
    machines.holds = load;
    // Off the forks of somebody who just got out: it only lies there.
    expect(machines.letGo()).toBe(load);
    expect(load).toMatchObject({ vx: 1, vy: 2, vh: 3 });
    Object.assign(works("crane"), { vx: 6, vy: 7 });
    machines.holds = load;
    expect(machines.has(load)).toBe(true);
    expect(machines.letGo()).toBe(load);
    expect(load).toMatchObject({ vx: 6, vy: 7, vh: 0 });
    expect([machines.holds, machines.has(load)]).toEqual([null, false]);
  });
});

describe("the hook of a crane", () => {
  const spotOf = ({ machines }: ReturnType<typeof paper>) => machines.spot();

  test("hangs on the arm where that looks, and that of a harbour crane only goes out and in", () => {
    const own = paper();
    own.works("crane", { turn: 0.3, out: 20 });
    const [x, y] = spotOf(own);
    expect(x).toBeCloseTo(AT.x + Math.cos(WAY + 0.3) * 20, 9);
    expect(y).toBeCloseTo(AT.y + Math.sin(WAY + 0.3) * 20, 9);
    own.works("gantry", { turn: 0.3, out: 20 });
    expect(spotOf(own)).toEqual([...beside(20, 0)]);
  });

  test("nothing moves when they work none", () => {
    const { machines, free, ground } = paper();
    machines.step(1, 0, 1, true);
    expect([machines.run, free.mock.calls, ground.mock.calls]).toEqual([null, [], []]);
  });

  test("gets going softly, goes 8.5 metres in a second, and slows down softly", () => {
    const own = paper();
    const run = own.works("crane", { turn: 0, out: 12 });
    const speed = () => Math.hypot(run.vx, run.vy);
    own.steps(1, WAY, 1);
    // Both ways over the map get 16 more in a second.
    expect(run.vx).toBeCloseTo(16 * STEP, 3);
    expect(run.vy).toBeCloseTo(16 * STEP, 3);
    own.steps(59, WAY, 1);
    expect(run.vx).toBeCloseTo(8.5 * DX, 1);
    expect(run.vy).toBeCloseTo(8.5 * DY, 1);
    expect(speed()).toBeCloseTo(8.5, 1);
    own.steps(60, WAY, 0.5);
    expect(speed()).toBeCloseTo(4.25, 1);
    const before = run.vy;
    own.steps(1, WAY, 0);
    expect(run.vy).toBeCloseTo(before - 16 * STEP, 2);
    own.steps(60, WAY, 0);
    expect(speed()).toBeCloseTo(0, 6);
  });

  test("along the arm it goes out and in, and across it the crane turns", () => {
    for (const turn of [0, 0.3, 2, -1.2]) {
      const own = paper();
      const run = own.works("crane", { turn, out: 20 });
      // At its full speed already, so one step says it all.
      const way = WAY + turn;
      Object.assign(run, { vx: Math.cos(way) * 8.5, vy: Math.sin(way) * 8.5 });
      own.steps(1, way, 1);
      expect(run.hook.out).toBeCloseTo(20 + 8.5 * STEP, 9);
      expect(run.hook.turn).toBeCloseTo(turn, 9);
      const side = way + Math.PI / 2;
      Object.assign(run.hook, { turn, out: 20 });
      Object.assign(run, { vx: Math.cos(side) * 8.5, vy: Math.sin(side) * 8.5 });
      own.steps(1, side, 1);
      expect(run.hook.out).toBeCloseTo(20, 9);
      expect(run.hook.turn).toBeCloseTo(turn + (8.5 / 20) * STEP, 9);
    }
  });

  test("it turns no faster than 0.55 in a second, and says how fast it really went", () => {
    for (const to of [1, -1]) {
      const own = paper();
      const run = own.works("crane", { turn: 0, out: 10 });
      const side = WAY + (to * Math.PI) / 2;
      Object.assign(run, { vx: Math.cos(side) * 8.5, vy: Math.sin(side) * 8.5 });
      own.steps(1, side, 1);
      expect(run.hook.turn).toBeCloseTo(to * 0.55 * STEP, 9);
      expect(Math.hypot(run.vx, run.vy)).toBeCloseTo(5.5, 3);
    }
  });

  test("close to the mast it turns as if it were 6 metres out", () => {
    const own = paper();
    const run = own.works("crane", { turn: 0, out: 5 });
    const side = WAY + Math.PI / 2;
    Object.assign(run, { vx: Math.cos(side) * 1.7, vy: Math.sin(side) * 1.7 });
    own.steps(1, side, 0.2);
    expect(run.hook.turn).toBeCloseTo((1.7 / 6) * STEP, 9);
  });

  test("stops at both ends of its arm, and then it goes no faster than it got there", () => {
    for (const [what, end, to] of [
      ["crane", 5, -1],
      ["crane", 39, 1],
      ["gantry", -12, -1],
      ["gantry", 34, 1],
    ] as const) {
      const own = paper();
      // A centimetre to go, at full speed.
      const run = own.works(what, { turn: 0, out: end - to * 0.01 });
      const way = to > 0 ? WAY : WAY + Math.PI;
      Object.assign(run, { vx: Math.cos(way) * 8.5, vy: Math.sin(way) * 8.5 });
      own.steps(1, way, 1);
      expect(run.hook.out, what).toBe(end);
      expect(Math.hypot(run.vx, run.vy)).toBeCloseTo(0.01 / STEP, 6);
      expect(run.hook.turn).toBeCloseTo(0, 9);
    }
  });

  test("a harbour crane does not turn, whichever way they push", () => {
    const own = paper();
    const run = own.works("gantry", { turn: 0.3, out: 10 });
    Object.assign(run, { vx: Math.cos(WAY) * 8.5, vy: Math.sin(WAY) * 8.5 });
    own.steps(1, WAY, 1);
    expect(run.hook.out).toBeCloseTo(10 + 8.5 * STEP, 9);
    own.steps(60, WAY + Math.PI / 2, 1);
    expect(run.hook.turn).toBe(0.3);
  });

  test("goes up by itself to where it hangs, 7 metres in a second, and down to there too", () => {
    for (const [what, high] of [
      ["crane", 15],
      ["gantry", 17],
    ] as const) {
      const own = paper();
      const run = own.works(what, { high: 10 });
      own.steps(1, 0, 0);
      expect(run.hook.high).toBeCloseTo(10 + 7 * STEP, 9);
      own.steps(90, 0, 0);
      expect(run.hook.high).toBeCloseTo(high, 9);
      run.hook.high = 20;
      own.steps(1, 0, 0);
      expect(run.hook.high).toBeCloseTo(20 - 6 * STEP, 9);
      own.steps(90, 0, 0);
      expect(run.hook.high).toBeCloseTo(high, 9);
    }
  });

  test("goes down 6 metres in a second, until it hangs just above the ground", () => {
    const own = paper();
    own.ground.mockReturnValue(2);
    const run = own.works("crane", { high: 10 });
    own.steps(1, 0, 0, true);
    expect(run.hook.high).toBeCloseTo(10 - 6 * STEP, 9);
    expect(own.ground).toHaveBeenLastCalledWith(...own.machines.spot());
    own.steps(120, 0, 0, true);
    expect(run.hook.high).toBeCloseTo(2.6, 9);
  });
});

describe("what hangs on it", () => {
  /** With its hook right above a spot. */
  const above = (high: number) => {
    const own = paper();
    const run = own.works("crane", { turn: 0, out: 20, high });
    const [x, y] = own.machines.spot();
    return { ...own, run, x, y };
  };
  const HIGH = vehicleOf("tamsin").high;

  test("it takes what it touches on its way down, and only then", () => {
    const { steps, puts, machines, free, run, x, y } = above(HIGH + 0.5);
    const car = puts("tamsin", x, y);
    steps(1, 0, 0);
    expect(machines.holds).toBeNull();
    expect(free).not.toHaveBeenCalled();
    run.hook.high = HIGH + 0.5;
    steps(1, 0, 0, true);
    expect(machines.holds).toBe(car);
    expect(free).not.toHaveBeenCalled();
    // The rope is 0.7 long.
    expect(run.hook.high).toBeCloseTo(HIGH + 0.7, 9);
  });

  test("its roof is not more than 0.7 from the hook, above it or below", () => {
    // In the step the hook goes down first.
    const down = 6 * STEP;
    for (const [off, takes] of [
      [0.65, true],
      [0.75, false],
      [-0.65, true],
      [-0.75, false],
    ] as const) {
      const { steps, puts, machines, x, y } = above(HIGH + 3 + off + down);
      const car = puts("tamsin", x, y, { h: 3 });
      steps(1, 0, 0, true);
      expect(machines.holds, String(off)).toBe(takes ? car : null);
    }
  });

  test("half a metre beside it is close enough", () => {
    for (const [off, takes] of [
      [0.45, true],
      [0.55, false],
    ] as const) {
      const { steps, puts, machines, x, y } = above(HIGH + 0.2);
      const car = puts("tamsin", x + vehicleOf("tamsin").long / 2 + off, y);
      steps(1, 0, 0, true);
      expect(machines.holds, String(off)).toBe(takes ? car : null);
    }
  });

  test("with nothing loose there it asks the town for what stands there", () => {
    const { steps, machines, free, loose, puts, run, x, y } = above(5);
    steps(1, 0, 0, true);
    expect(free.mock.calls).toEqual([[x, y, 5 - 6 * STEP]]);
    expect(machines.holds).toBeNull();
    const box = puts("steelbox1", x, y, { h: 2.6 });
    loose.length = 0;
    free.mockReturnValue(box);
    steps(1, 0, 0, true);
    expect(machines.holds).toBe(box);
    expect(run.hook.high).toBeCloseTo(2.6 + box.vehicle.high + 0.7, 9);
  });

  test("it hangs 0.7 below the hook, goes as fast as that, and what they drop is their doing", () => {
    const { steps, puts, machines, free, run, x, y } = above(10);
    const car = puts("tamsin", x, y, { trailer: {} as never });
    machines.holds = car;
    Object.assign(run, { vx: 3, vy: 4 });
    steps(1, Math.atan2(4, 3), 5 / 8.5);
    const [nx, ny] = machines.spot();
    expect(car).toMatchObject({ x: nx, y: ny, vx: run.vx, vy: run.vy, trailer: null });
    expect(car).toMatchObject({ vh: 0, spin: 0, idle: 0, by: ME });
    expect(car.h).toBeCloseTo(run.hook.high - 0.7 - HIGH, 9);
    expect(nx).not.toBe(x);
    expect(free).not.toHaveBeenCalled();
  });

  test("with something on it the hook only goes down until that stands on the ground", () => {
    const { steps, puts, machines, free, ground, run, x, y } = above(6);
    ground.mockReturnValue(1);
    const car = puts("tamsin", x, y);
    machines.holds = car;
    steps(120, 0, 0, true);
    expect(run.hook.high).toBeCloseTo(1 + HIGH + 0.7, 9);
    expect(car.h).toBeCloseTo(1, 9);
    expect(free).not.toHaveBeenCalled();
  });

  test("the key for the handbrake lowers it, and the one to run too", () => {
    const wish = { hand: false, run: false } as Parameters<typeof lowers>[0];
    expect(lowers(wish)).toBe(false);
    expect(lowers({ ...wish, hand: true })).toBe(true);
    expect(lowers({ ...wish, run: true })).toBe(true);
  });
});

describe("forks and a grab", () => {
  /** In a forklift or a grabber that looks to the north-east, and something so far before it. */
  const DIR = 0.7;
  function drives(name = "prongs") {
    const own = paper();
    const car = own.puts(name, 30, 40, { dir: DIR, h: 2, vx: 6, vy: 7 });
    const ahead = (far: number, side = 0) =>
      [
        30 + Math.cos(DIR) * (car.long / 2 + far) - Math.sin(DIR) * side,
        40 + Math.sin(DIR) * (car.long / 2 + far) + Math.cos(DIR) * side,
      ] as const;
    /** With its middle so far before the nose. It lies across, so that is half its width more than where it begins. */
    const lies = (far: number, more: Partial<Loose> = {}, what = "tamsin") =>
      own.puts(what, ...ahead(far), { dir: DIR + Math.PI / 2, h: 2, ...more });
    return { ...own, car, ahead, lies };
  }
  const HALF = vehicleOf("tamsin").wide / 2;

  test("say what they can do, and no other car can", () => {
    const { machines, car, puts } = drives();
    expect(machines.liftOf(car)).toBe("Lift");
    expect(machines.liftOf(puts("boxgrabber", 0, 0))).toBe("Lift");
    expect(machines.liftOf(puts("tamsin", 0, 0))).toBeNull();
    machines.holds = puts("tamsin", 0, 0);
    expect(machines.liftOf(car)).toBe("Put down");
    expect(machines.liftOf(machines.holds)).toBeNull();
  });

  test("take what stands between just before them and 2.2 metres further", () => {
    for (const [far, takes] of [
      [0.6 - HALF - 0.15, true],
      [0.6 - HALF - 0.25, false],
      [1, true],
      [2.2 + HALF + 0.15, true],
      [2.2 + HALF + 0.25, false],
    ] as const) {
      const { machines, car, lies } = drives();
      const load = lies(far);
      machines.lift(car);
      expect(machines.holds, far.toFixed(2)).toBe(takes ? load : null);
    }
  });

  test("the closest first, and only at their own height", () => {
    const { machines, car, lies, loose } = drives();
    const [far, close] = [lies(1.4 + HALF), lies(0.6 - HALF)];
    machines.lift(car);
    expect(machines.holds).toBe(close);
    machines.holds = null;
    for (const [h, takes] of [
      [2.95, true],
      [3.05, false],
      [1.05, true],
      [0.95, false],
    ] as const) {
      Object.assign(far, { h });
      loose.splice(0, loose.length, car, far);
      machines.holds = null;
      machines.lift(car);
      expect(machines.holds, String(h)).toBe(takes ? far : null);
    }
  });

  test("a forklift lifts 2600 kilos and a grabber 30,000", () => {
    for (const [name, most] of [
      ["prongs", 2600],
      ["boxgrabber", 30000],
    ] as const) {
      const { machines, car, lies } = drives(name);
      const load = lies(1, { mass: most + 1 });
      machines.lift(car);
      expect(machines.holds, name).toBeNull();
      load.mass = most;
      machines.lift(car);
      expect(machines.holds, name).toBe(load);
    }
  });

  test("what is not loose yet they ask the town for, at each of the three spots and a metre up", () => {
    const { machines, car, ahead, free, lies, loose } = drives();
    machines.lift(car);
    const asked = [0.6, 1.4, 2.2].map((far) => [...ahead(far), 3]);
    expect(free.mock.calls.flat().map((v) => v.toFixed(6))).toEqual(
      asked.flat().map((v) => v.toFixed(6)),
    );
    // They never lift themselves, and nothing that is too heavy. Further on there can be something else.
    const [heavy, load] = [lies(9, { mass: 9000 }), lies(9)];
    loose.length = 0;
    free.mockReturnValueOnce(car).mockReturnValueOnce(heavy).mockReturnValueOnce(load);
    machines.lift(car);
    expect(machines.holds).toBe(load);
  });

  test("a car without forks lifts nothing, and carries nothing", () => {
    const { machines, puts, free } = drives();
    const car = puts("merrow", 0, 0);
    machines.lift(car);
    expect(free).not.toHaveBeenCalled();
    const load = puts("tamsin", 9, 9);
    machines.holds = load;
    machines.follow(car);
    machines.lift(car);
    expect(load).toMatchObject({ x: 9, y: 9, vx: 1, vy: 2, vh: 3 });
    expect(machines.holds).toBe(load);
  });

  test("the same button puts it down, and it goes on as they drove", () => {
    const { machines, car, lies } = drives();
    const load = lies(1);
    machines.lift(car);
    machines.lift(car);
    expect(machines.holds).toBeNull();
    expect(load).toMatchObject({ vx: 6, vy: 7, vh: 0 });
  });

  test("it lies on the forks as it stood there, however that was turned", () => {
    for (const [turned, half] of [
      [0, vehicleOf("tamsin").long / 2],
      [Math.PI / 2, HALF],
      [Math.PI, vehicleOf("tamsin").long / 2],
      [-Math.PI / 2, HALF],
    ] as const) {
      const { machines, car, lies, ahead } = drives();
      const load = lies(1, { dir: DIR + turned });
      machines.lift(car);
      machines.follow(car);
      const [x, y] = ahead(half - 0.4);
      expect(load.x).toBeCloseTo(x, 9);
      expect(load.y).toBeCloseTo(y, 9);
      expect(load.dir).toBeCloseTo(DIR + turned, 9);
      expect(load).toMatchObject({ vx: 6, vy: 7, vh: 0, by: ME });
      // And it turns along.
      car.dir += 0.5;
      machines.follow(car);
      expect(load.dir).toBeCloseTo(DIR + turned + 0.5, 9);
    }
  });

  test("it comes up 1.4 metres in a second, until it is as high as they lift", () => {
    for (const [name, high] of [
      ["prongs", 1.1],
      ["boxgrabber", 2.3],
    ] as const) {
      const { machines, car, lies } = drives(name);
      const load = lies(1);
      machines.lift(car);
      machines.follow(car);
      expect(load.h).toBeCloseTo(2 + 1.4 * STEP, 9);
      for (let k = 0; k < 200; k++) machines.follow(car);
      expect(load.h).toBeCloseTo(2 + high, 9);
      // Down a slope it goes along at once.
      car.h = 1;
      machines.follow(car);
      expect(load.h).toBeCloseTo(1 + high, 9);
    }
  });

  test("with nothing on them nothing follows", () => {
    const { machines, car } = drives();
    machines.follow(car);
    expect(machines.holds).toBeNull();
  });
});
