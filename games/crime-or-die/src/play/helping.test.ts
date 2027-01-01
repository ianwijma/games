/** What a player holds the button for beside somebody or something: a friend who cannot get up alone, and the job of the group. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import type { Does, JobSight } from "../features/jobs/types";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { BESIDE, type Friend, HELP_TIME } from "../people/health";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";
import { when } from "./testwhen";
import { aidOf, noOwn } from "./upgrades";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);

/** A player on their feet, and a friend on the ground a metre to the east of them. */
const start = () => {
  const own = policeTown(city, HERE);
  own.police.strength = "off";
  own.run(STEP);
  const { me, hero } = own;
  const lies = (id: string, x = 1, more: Partial<Friend> = {}): Friend => ({
    ...{ id, name: id, x: hero.x + x, y: hero.y, h: hero.h, shop: 0, state: "down", ...more },
  });
  const helps = vi.spyOn(me.town.systems.health, "helpUp").mockImplementation(() => {});
  return { ...own, lies, helps };
};

describe("a friend who cannot get up alone", () => {
  test("has to lie within reach, at the same height and in the same place", () => {
    const { me, lies } = start();
    const finds = (...all: Friend[]) => {
      me.friends = all;
      return me.patient()?.id ?? null;
    };
    expect(finds()).toBeNull();
    // On a roof, so it is about how much higher the one is than the other.
    me.hero.h = 5;
    expect(finds(lies("bo"))).toBe("bo");
    expect(finds(lies("bo", BESIDE - 0.02))).toBe("bo");
    expect(finds(lies("bo", BESIDE + 0.02))).toBeNull();
    expect(finds(lies("bo", 1, { state: "walk" }))).toBeNull();
    expect(finds(lies("bo", 1, { shop: 3 }))).toBeNull();
    expect(finds(lies("bo", 1, { h: me.hero.h + 1.45 }))).toBe("bo");
    expect(finds(lies("bo", 1, { h: me.hero.h - 1.55 }))).toBeNull();
    // Of more than one it is the closest, whoever comes first.
    expect(finds(lies("bo", 1), lies("al", -0.5), lies("cy", 0.7))).toBe("al");
  });

  test("gets no help from somebody who has something else to do", () => {
    const { me, hero, lies, seat } = start();
    me.friends = [lies("bo")];
    const car = seat();
    hero.car = null;
    const finds = () => me.patient();
    for (const so of [{ car }, { rides: car }, { down: 0.1 }, { z: 0.1 }, { swims: true }]) {
      expect(when(hero, so, finds), Object.keys(so)[0]).toBeNull();
    }
    expect(when(me.machines, { run: {} }, finds)).toBeNull();
    expect(when(me.vitals, { condition: "down" }, finds)).toBeNull();
    expect(when(me, { inBed: {} }, finds)).toBeNull();
    expect(when(me, { seat: {} }, finds)).toBeNull();
    expect(when(me, { travels: { now: { kind: "ride" } } }, finds)).toBeNull();
    expect(finds()?.id).toBe("bo");
  });

  test("gets up after a few seconds, while they kneel there", () => {
    const { me, hero, lies, helps, run } = start();
    me.friends = [lies("bo", 0.4, { y: hero.y + 0.3 })];
    const wish = { help: true, push: 1, toward: Math.PI };
    const { x, y } = hero;
    hero.v = 3;
    run(STEP, wish);
    expect(me.tending).toEqual({ id: "bo", t: STEP });
    expect(hero.v).toBe(0);
    expect(hero.dx).toBeCloseTo(0.8, 6);
    expect(hero.dy).toBeCloseTo(0.6, 6);
    run(HELP_TIME - STEP * 4, wish);
    expect(helps).not.toHaveBeenCalled();
    expect(me.tending?.t).toBeGreaterThan(HELP_TIME - STEP * 5);
    // Only the step in which it is done: after that they would begin again.
    for (let k = 0; k < 6 && helps.mock.calls.length === 0; k++) run(STEP / 2, wish);
    expect(helps.mock.calls).toEqual([["bo"]]);
    expect(me.tending).toBeNull();
    expect([hero.x, hero.y]).toEqual([x, y]);
  });

  test("has to wait again when they let go, or when it is about somebody else", () => {
    const { me, hero, lies, run } = start();
    me.friends = [lies("bo")];
    run(0.5, { help: true });
    expect(me.tending?.t).toBeGreaterThan(0.4);
    run(STEP);
    expect(me.tending).toBeNull();
    run(0.5, { help: true });
    me.friends = [lies("al")];
    run(STEP, { help: true });
    expect(me.tending).toEqual({ id: "al", t: STEP });
    // Without anybody there they walk on, with the button down too.
    me.friends = [];
    const { x } = hero;
    run(0.5, { help: true, push: 1, toward: 0 });
    expect(me.tending).toBeNull();
    expect(hero.x).toBeGreaterThan(x + 0.5);
  });

  test("who lies in the very same spot turns nobody round", () => {
    const { me, hero, lies, run } = start();
    Object.assign(hero, { dx: 0, dy: 1 });
    me.friends = [lies("bo", 0.05)];
    run(STEP, { help: true });
    expect([hero.dx, hero.dy]).toEqual([0, 1]);
    me.friends = [lies("bo", 0.12)];
    run(STEP, { help: true });
    expect(hero.dx).toBeCloseTo(1, 6);
  });

  test("somebody who learned it is quicker", () => {
    const { me, lies, helps, run } = start();
    expect(me.aids).toBe(HELP_TIME);
    Object.assign(me, { ups: { ...noOwn(), aid: 2 } });
    expect(me.aids).toBe(aidOf(2));
    expect(aidOf(2)).toBeLessThan(HELP_TIME / 2);
    me.friends = [lies("bo")];
    run(aidOf(2) + STEP * 2, { help: true });
    expect(helps).toHaveBeenCalled();
  });
});

describe("the job of the group", () => {
  /** What the town says of it now. */
  const job = (more: Partial<JobSight>) => {
    const own = start();
    const { me } = own;
    const sight = { can: "none", carries: false, ...more } as JobSight;
    const asks = vi.spyOn(me.town.systems.jobs, "sight").mockReturnValue(sight);
    const does = vi.spyOn(me.town.systems.jobs, "does").mockImplementation(() => {});
    return { ...own, sight, asks, does };
  };

  test("is what the town says", () => {
    const { me, sight, asks } = job({});
    expect(me.job).toBe(sight);
    expect(asks).toHaveBeenLastCalledWith(me);
  });

  test("they work on it for as long as they hold the button", () => {
    const { me, hero, does, run, sight } = job({ can: "work" });
    const { x } = hero;
    hero.v = 3;
    // Before anybody did anything, too.
    expect(policeTown(city, HERE).me.works).toBe(false);
    run(STEP, { help: true, push: 1, toward: 0 });
    expect([me.works, hero.v, hero.x]).toEqual([true, 0, x]);
    run(0.3, { help: true, push: 1, toward: 0 });
    // Only once: the town knows it then.
    expect(does.mock.calls).toEqual([[me, "work", true]]);
    run(0.2, { push: 1, toward: 0 });
    expect(me.works).toBe(false);
    expect(does.mock.calls).toEqual([
      [me, "work", true],
      [me, "work", false],
    ]);
    expect(hero.x).toBeGreaterThan(x);
    // There is something else to do there now.
    sight.can = "take";
    run(0.2, { help: true });
    expect([me.works, does.mock.calls.length]).toEqual([false, 2]);
  });

  test("nobody fights while they work, and a friend on the ground goes first", () => {
    const { me, does, lies, run } = job({ can: "work" });
    const fights = vi.spyOn(me.fight, "step").mockImplementation(() => {});
    const both = { fire: true, tap: true };
    run(STEP / 2, { ...both, help: true });
    expect(me.works).toBe(true);
    expect(fights.mock.lastCall?.[0]).toMatchObject({ fire: false, tap: false });
    run(STEP / 2, both);
    expect(me.works).toBe(false);
    expect(fights.mock.lastCall?.[0]).toMatchObject(both);
    does.mockClear();
    me.friends = [lies("bo")];
    run(STEP / 2, { help: true });
    expect([me.tending?.id, me.works]).toEqual(["bo", false]);
    expect(does).not.toHaveBeenCalled();
  });

  test("they pick something up or put it down, on their feet", () => {
    const { me, hero, does, sight, seat } = job({});
    const handles = (can: Does) => {
      does.mockClear();
      sight.can = can;
      return [me.handles(), does.mock.calls.map(([, what]) => what)];
    };
    expect(handles("none")).toEqual([false, []]);
    expect(handles("work")).toEqual([false, []]);
    expect(handles("take")).toEqual([true, ["take"]]);
    expect(handles("put")).toEqual([true, ["put"]]);
    expect(does).toHaveBeenLastCalledWith(me, "put");
    seat();
    expect(handles("take")).toEqual([false, []]);
    hero.car = null;
    vi.mocked(me.town.systems.jobs.sight).mockReturnValue(null);
    expect(handles("take")).toEqual([false, []]);
  });

  test("a sack is on their back while they are on their feet", () => {
    const { me, hero, sight, seat } = job({ carries: true });
    expect(me.hauls).toBe(true);
    sight.carries = false;
    expect(me.hauls).toBe(false);
    sight.carries = true;
    hero.down = 0.5;
    expect(me.hauls).toBe(false);
    hero.down = 0;
    seat();
    expect(me.hauls).toBe(false);
    hero.car = null;
    Object.assign(me, { travels: { now: { kind: "wait" } } });
    expect(me.hauls).toBe(false);
    Object.assign(me, { travels: null });
    expect(me.hauls).toBe(true);
    vi.mocked(me.town.systems.jobs.sight).mockReturnValue(null);
    expect(me.hauls).toBe(false);
  });
});
