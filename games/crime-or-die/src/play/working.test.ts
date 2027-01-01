/** What a player holds the button for at the job of the group, and that a friend on the ground goes before it. */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../drive/car";
import type { Does, JobSight } from "../features/jobs/types";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Friend } from "../people/health";
import { policeTown } from "./testpolice";
import { PLAIN, testSpot } from "./testspot";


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
