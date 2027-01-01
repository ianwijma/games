/** What a vehicle does besides driving: which button there is, and the arm of a digger, that takes along whatever stands in its way. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Body } from "../traffic/body";
import { APART } from "./height";
import type { Kerb } from "./kerb";
import type { Loose } from "./loose";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  return own;
};

describe("the button for what a vehicle does", () => {
  test("says what that is", () => {
    const { me, hero, seat } = start();
    const inside = (name: string) => {
      hero.car = null;
      seat(name);
      return me.special();
    };
    expect(me.special()).toBeNull();
    expect(inside("merrow")).toBeNull();
    expect(inside("fire-engine")).toBe("Water");
    expect(inside("moleclaw")).toBe("Swing");
    expect(inside("prongs")).toBe("Lift");
    Object.assign(me.machines, { holds: hero.car });
    expect(me.special()).toBe("Put down");
    // A crane goes before what they sit in.
    Object.assign(me.machines, { run: {} });
    expect(me.special()).toBe("Let go");
    Object.assign(me.machines, { holds: null });
    expect(me.special()).toBeNull();
    Object.assign(me.machines, { run: null });
    me.wild = true;
    expect(["merrow", "fire-engine", "moleclaw", "prongs"].map(inside)).toEqual([
      ...["Nitro", "Nitro", "Nitro", "Nitro"],
    ]);
  });

  test("says how long nitro still takes, but not while it burns", () => {
    const { me, seat } = start();
    seat("merrow");
    const nitro = vi.spyOn(me, "nitro", "get");
    const says = (burns: boolean, wait: number) => {
      nitro.mockReturnValue({ full: 0.5, burns, wait });
      return me.special();
    };
    expect([says(false, 0), says(false, 3), says(true, 18)]).toEqual([
      ...["Nitro", "Nitro in 3", "Nitro"],
    ]);
  });

  test("works once for every push, and a load follows in every step", () => {
    const { me, run, seat } = start();
    const { machines } = me;
    const lift = vi.spyOn(machines, "lift").mockImplementation(() => {});
    const follow = vi.spyOn(machines, "follow").mockImplementation(() => {});
    const letGo = vi.spyOn(machines, "letGo").mockImplementation(() => null);
    const count = () => {
      const all = [lift, follow, letGo].map((f) => f.mock.calls.length);
      for (const f of [lift, follow, letGo]) f.mockClear();
      return all;
    };
    const steps = (many: number, special: boolean) => {
      for (let k = 0; k < many; k++) run(STEP / 2, { special });
      return count();
    };
    // On their feet nothing hangs on anything.
    expect(steps(3, true)).toEqual([0, 0, 3]);
    expect(steps(1, false)).toEqual([0, 0, 1]);
    const fork = seat("prongs");
    expect(steps(4, true)).toEqual([1, 4, 0]);
    expect(steps(2, false)).toEqual([0, 2, 0]);
    run(STEP / 2, { special: true });
    expect(lift).toHaveBeenLastCalledWith(fork);
    expect(follow).toHaveBeenLastCalledWith(fork);
    expect(count()).toEqual([1, 1, 0]);
    run(STEP / 2);
    count();
    // A car without forks, and without an arm.
    me.hero.car = null;
    const car = seat("merrow");
    expect(steps(2, true)).toEqual([0, 2, 0]);
    expect(car.arm).toBeUndefined();
    expect(steps(1, false)).toEqual([0, 1, 0]);
    // In a crane it is only about its hook.
    me.hero.car = null;
    vi.spyOn(machines, "step").mockImplementation(() => {});
    vi.spyOn(machines, "spot").mockImplementation(() => [me.hero.x, me.hero.y]);
    Object.assign(machines, { run: { vx: 0, vy: 0 } });
    expect(steps(3, true)).toEqual([0, 0, 1]);
    expect(steps(2, false)).toEqual([0, 0, 0]);
  });

  test("comes after what they do with their hands, and a load hangs before it follows", () => {
    const { me, run, seat } = start();
    const order: string[] = [];
    const tells = (what: string) => () => void order.push(what);
    vi.spyOn(me.fight, "step").mockImplementation(tells("fight"));
    vi.spyOn(me.machines, "lift").mockImplementation(tells("lift"));
    vi.spyOn(me.machines, "follow").mockImplementation(tells("follow"));
    seat("prongs");
    run(STEP / 2, { special: true });
    expect(order).toEqual(["fight", "lift", "follow"]);
  });

  test("nitro lights once for every push, however long that is", () => {
    const { me, run, seat } = start();
    seat("merrow");
    const boosts = vi.spyOn(me.bottles, "boosts").mockReturnValue(true);
    for (let k = 0; k < 4; k++) run(STEP / 2, { special: true });
    expect(boosts).toHaveBeenCalledTimes(1);
    run(STEP / 2);
    run(STEP / 2, { special: true });
    expect(boosts).toHaveBeenCalledTimes(2);
  });

  test("the very first step can be a push", () => {
    const { me, run, seat } = policeTown(city, HERE);
    const lift = vi.spyOn(me.machines, "lift").mockImplementation(() => {});
    seat("prongs");
    run(STEP / 2, { special: true });
    expect(lift).toHaveBeenCalledTimes(1);
  });

  test("a fire engine sprays for as long as it is down", () => {
    const { me, run, seat } = start();
    const jet = { x: 1, y: 2, tx: 3, ty: 4 };
    const spray = vi.spyOn(me.town.systems.fire, "spray").mockReturnValue(jet);
    const engine = seat("fire-engine");
    run(STEP / 2);
    expect(me.jet).toBeNull();
    for (let k = 0; k < 3; k++) {
      run(STEP / 2, { special: true });
      expect(me.jet).toBe(jet);
    }
    expect(spray.mock.calls).toEqual([[engine], [engine], [engine]]);
    run(STEP / 2);
    expect(me.jet).toBeNull();
    engine.damage = 100;
    run(STEP / 2, { special: true });
    expect(me.jet).toBeNull();
    engine.damage = 99;
    run(STEP / 2, { special: true });
    expect(me.jet).toBe(jet);
    // Not when they just got out of it, and not out of any other car.
    me.hero.car = null;
    run(STEP / 2, { special: true });
    expect(me.jet).toBeNull();
    seat("merrow");
    run(STEP / 2, { special: true });
    expect([me.jet, spray.mock.calls.length]).toEqual([null, 4]);
  });
});

describe("the arm of a digger", () => {
  /** Radians in a step, and in how many parts of a radian it looks whether it hits something. */
  const [TURNS, PARTS] = [4.6 * STEP, 5];
  /** Every way that the arm points when it looks what is there, from straight ahead on. */
  const rays: number[] = [];
  for (let arm = TURNS; arm < Math.PI * 2; arm += TURNS) {
    if (Math.floor((arm - TURNS) * PARTS) !== Math.floor(arm * PARTS)) rays.push(arm);
  }
  /** Metres to the two places of the arm that hit something. */
  const [NEAR, FAR] = [3.2, 5];
  const DIR = 0.7;

  const digs = () => {
    const own = start();
    const { me, town, seat, flow, run } = own;
    const digger = seat("moleclaw", DIR);
    run(STEP);
    // Only what a test puts there, and the digger itself runs into nothing.
    [me.near.kerbs, flow.bodies] = [[], []];
    for (const c of [...town.loose]) if (c !== digger) town.remove(c);
    vi.spyOn(town, "crash").mockImplementation(() => {});
    // On a deck, and it stays there: so it is about how much higher something is than the digger.
    Object.defineProperty(digger, "h", { get: () => 4, set: () => {} });
    const hits: string[] = [];
    const names = new Map<unknown, string>();
    const notes = (did: string, what: unknown, ...more: unknown[]) =>
      hits.push([names.get(what) ?? "?", did, ...more].join(" "));
    /** The arm goes round, so what it hits flies the way that it moves. */
    const way = (vx: number, vy: number) => {
      const off = Math.atan2(vy, vx) - Math.PI / 2 - DIR;
      const arm = ((off % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      return `at ${rays.findIndex((r) => Math.abs(r - arm) < 1e-6)}, ${Math.hypot(vx, vy).toFixed(2)}`;
    };
    vi.spyOn(town, "knockDown").mockImplementation((w, vx, vy, soft) => {
      notes(`falls ${way(vx, vy)}`, w, soft);
      return true;
    });
    vi.spyOn(town, "unpark").mockImplementation((k) => {
      notes("is loose", k);
      return digger;
    });
    vi.spyOn(town, "smash").mockImplementation((k, vx, vy) => {
      notes(`breaks ${way(vx, vy)}`, k);
    });
    vi.spyOn(town, "outOfTraffic").mockImplementation((b) => {
      notes("is no traffic", b);
      return null;
    });
    vi.spyOn(town, "shove").mockImplementation((c, vx, vy, by) => {
      notes(`is pushed ${way(vx, vy)}`, c, by === me);
    });
    const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
    /** Where the arm points when it looks for the `ray`th time, so many metres from the middle of the digger. */
    const spot = (ray: number, far: number) => {
      const way = DIR + (rays[ray] as number);
      return { x: digger.x + Math.cos(way) * far, y: digger.y + Math.sin(way) * far, dir: way };
    };
    /** One time round, step by step: only the players and what they drive, so nothing else moves. */
    const swings = (wish = { special: true }) => {
      const { x, y } = digger;
      const still = { x, y, dir: DIR, vx: 0, vy: 0, spin: 0 };
      hits.length = 0;
      for (let k = 0; k < 90; k++) {
        me.move({ ...HANDS, special: k === 0 && wish.special });
        Object.assign(digger, still);
      }
      // One at a time and once: how often it is hit follows from how close it is.
      return [...new Set(hits)].sort();
    };
    return { ...own, me, town, flow, digger, names, spot, swings, flash };
  };
  const HANDS = {
    ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
  };

  test("goes round once, for one push", () => {
    const { me, digger, run } = digs();
    run(STEP);
    expect(digger.arm).toBeUndefined();
    digger.damage = 100;
    run(STEP / 2, { special: true });
    expect(digger.arm).toBeUndefined();
    digger.damage = 0;
    run(STEP / 2);
    run(STEP / 2, { special: true });
    expect(digger.arm).toBeCloseTo(TURNS, 9);
    let steps = 1;
    // A second push does not begin it again.
    for (; digger.arm !== undefined && steps < 200; steps++)
      run(STEP / 2, { special: steps % 2 === 0 });
    expect(steps).toBe(Math.ceil((Math.PI * 2) / TURNS));
    expect(me.hero.car).toBe(digger);
  });

  test("throws over who stands there", () => {
    const { flow, spot, swings, names, somebody, digger } = digs();
    const walks = (name: string, ray: number, far: number, low = 0) => {
      const w = somebody(20);
      const { x, y } = spot(ray, far);
      Object.assign(w, { x, y, low: digger.h + low });
      names.set(w, name);
    };
    walks("far enough", 2, FAR + 1.35);
    walks("just within reach", 6, FAR + 1.25);
    walks("just too close", 12, NEAR - 1.35);
    walks("close", 16, NEAR - 1.25);
    walks("on a wall", 20, FAR, APART - 0.05);
    walks("on a roof", 24, FAR, APART + 0.05);
    walks("in a ditch", 27, FAR, -APART - 0.05);
    expect(flow.people.walkers.length).toBeGreaterThanOrEqual(7);
    const falls = swings();
    const who = (name: string) => falls.filter((f) => f.startsWith(name));
    expect(who("far enough")).toEqual([]);
    expect(who("just within reach")).toEqual(["just within reach falls at 6, 13.00 false"]);
    expect(who("just too close")).toEqual([]);
    expect(who("close")).toEqual(["close falls at 16, 13.00 false"]);
    expect(who("on a wall")).toContain("on a wall falls at 20, 13.00 false");
    expect(who("on a roof")).toEqual([]);
    expect(who("in a ditch")).toEqual([]);
  });

  test("takes along what stands at the side of the street", () => {
    const { me, spot, swings, names, digger } = digs();
    const stands = (name: string, what: Kerb["what"], ray: number, far: number, high = 0) => {
      const { x, y } = spot(ray, far);
      const kerb = { ...{ key: name, x, y, dx: 1, dy: 0, dice: 0.5, h: digger.h + high }, what };
      names.set(kerb, name);
      return kerb as Kerb;
    };
    // The arm is longer than the reach round a car, so only the outer edge of that can be asked.
    me.near.kerbs = [
      stands("parked", "car", 3, FAR + 3.35),
      stands("parked further", "car", 9, FAR + 3.45),
      stands("parked on a deck", "car", 15, FAR, APART + 0.05),
      stands("parked on a ramp", "car", 15, FAR, APART - 0.05),
      stands("a bin", "loose", 21, FAR + 1.45),
      stands("a bin further", "loose", 26, FAR + 1.55),
      stands("a tree", "tree", 28, FAR),
    ];
    expect(swings()).toEqual([
      "a bin breaks at 21, 13.00",
      "parked is loose",
      "parked on a ramp is loose",
    ]);
  });

  test("takes cars out of the traffic, but no tram", () => {
    const { flow, spot, swings, names, digger } = digs();
    const LONG = 4;
    const drives = (name: string, kind: Body["kind"], ray: number, far: number, more = {}) => {
      const { x, y } = spot(ray, far);
      const vehicle = vehicleOf("merrow");
      const b = Object.assign(new Body(ray, kind, LONG, 2, 0.5), { x, y, h: digger.h, vehicle });
      names.set(b, name);
      return Object.assign(b, more);
    };
    flow.bodies = [
      drives("a car", "car", 3, FAR + LONG / 2 + 0.95),
      drives("a car further", "car", 9, FAR + LONG / 2 + 1.05),
      drives("a tram", "tram", 15, FAR + 1),
      drives("a car on a bridge", "car", 20, FAR, { h: digger.h + APART + 0.05 }),
      drives("a car on a ramp", "car", 20, FAR, { h: digger.h + APART - 0.05 }),
      drives("something else", "bus", 26, FAR, { vehicle: undefined }),
    ];
    expect(swings()).toEqual(["a car is no traffic", "a car on a ramp is no traffic"]);
  });

  test("pushes cars that stand loose, and the ground shakes", () => {
    const { me, town, spot, swings, names, flash, digger } = digs();
    const loose = (name: string, ray: number, off: number, high = 0): Loose => {
      const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, HERE.x + 40, HERE.y, 0);
      // Its nose or its tail to the digger.
      const at = spot(ray, FAR + car.long / 2 + off);
      Object.assign(car, { ...at, h: digger.h + high, driven: false });
      names.set(car, name);
      return car;
    };
    loose("a car", 3, 0.75);
    loose("a car further", 9, 0.85);
    loose("a car on a deck", 20, 0.4, APART + 0.05);
    me.shake = 0;
    const seen: number[] = [];
    const { move } = me;
    vi.spyOn(me, "move").mockImplementation((wish) => {
      move.call(me, wish);
      seen.push(me.shake);
    });
    expect(swings()).toEqual(["a car is pushed at 3, 13.00 true"]);
    expect(Math.max(...seen)).toBe(0.16);
    const { x, y } = spot(3, FAR);
    expect(flash.mock.calls).toEqual([["glass", expect.closeTo(x, 6), expect.closeTo(y, 6)]]);
    // It never makes less of it than there is.
    me.shake = 9;
    seen.length = 0;
    swings();
    expect(Math.min(...seen.slice(0, 5))).toBeGreaterThan(0.16);
  });
});
