/** A pin of your own on the maps (feedback 313), and where a job sends you next (feedback 320). */
import { describe, expect, test } from "vitest";
import { NO_SIGHT } from "../features/jobs/rules-consts";
import type { JobSight } from "../features/jobs/types";
import type { Goal } from "./goal";
import { Waypoint } from "./guide";
import { JobCalls, placeOf } from "./jobplace";
import type { World } from "./world";

type Knows = Pick<World, "hero" | "friends" | "town" | "job">;
const job = (marks: JobSight["marks"], more: Partial<JobSight> = {}): JobSight => ({
  ...{ ...NO_SIGHT, lies: [], piles: [], raids: [], clues: [] },
  ...{ marks, ...more },
});
/** Somebody on foot at the middle of the map, as far as a pin has to know. */
const world = (more: Partial<Record<keyof Knows, unknown>> = {}) =>
  ({
    hero: { x: 0, y: 0, car: null, rides: null },
    ...{ friends: [], town: { systems: { finds: { marks: [] } } }, job: null },
    ...more,
  }) as unknown as Knows & { job: JobSight | null };
const spot = (x: number, y: number, more: Partial<Goal> = {}): Goal => ({
  ...{ name: "Your spot", x, y },
  ...more,
});

describe("a waypoint", () => {
  test("stays until they are there, or take it away", () => {
    const w = world();
    const pin = new Waypoint(w);
    const goal = spot(300, 0);
    pin.set(goal);
    pin.look();
    expect(pin.goal).toBe(goal);
    w.hero.x = 295;
    pin.look();
    expect(pin.goal).toBeNull();
    pin.set(goal);
    pin.set(null);
    expect(pin.goal).toBeNull();
  });

  test("goes along with a friend, also when they stand beside you, until they leave the city", () => {
    const friend = { id: "bo", name: "Bo", x: 200, y: 0 };
    const w = world({ friends: [friend] });
    const pin = new Waypoint(w);
    pin.set(spot(200, 0, { friend: "bo" }));
    Object.assign(friend, { x: 2, y: 1 });
    pin.look();
    expect(pin.goal).toMatchObject({ x: 2, y: 1 });
    Object.assign(w, { friends: [] });
    pin.look();
    expect(pin.goal).toBeNull();
  });

  test("of a job moves along with that, and is gone when the job goes on to something else", () => {
    const w = world({ job: job([["goal", 400, 0]]) });
    const pin = new Waypoint(w);
    pin.set(spot(400, 0, { job: "goal" }));
    w.job = job([["goal", 430, 10]]);
    pin.look();
    expect(pin.goal).toMatchObject({ x: 430, y: 10 });
    w.job = job([["drop", 900, 0]]);
    pin.look();
    expect(pin.goal).toBeNull();
  });
});

describe("where a job sends you", () => {
  test("is the closest one of what counts now", () => {
    const two = job([
      ["ship", 50, 0],
      ["goal", 700, 0],
      ["goal", 300, 0],
      ["foe", 10, 0],
    ]);
    expect(placeOf(world({ job: two }))).toEqual({ what: "goal", x: 300, y: 0 });
    expect(placeOf(world())).toBeNull();
    expect(placeOf(world({ job: job([["foe", 10, 0]]) }))).toBeNull();
  });

  test("is where it has to go as soon as they have some of it with them", () => {
    const marks: JobSight["marks"] = [
      ["goal", 100, 0],
      ["drop", 800, 0],
    ];
    expect(placeOf(world({ job: job(marks) }))?.what).toBe("goal");
    expect(placeOf(world({ job: job(marks, { carries: true }) }))?.what).toBe("drop");
    expect(placeOf(world({ job: job(marks, { loaded: 2 }) }))?.what).toBe("drop");
  });

  test("is news once for every place, and not for a van that drives on", () => {
    const w = world({ job: job([["goal", 500, 0]]) });
    const calls = new JobCalls();
    calls.look(w);
    expect(calls).toMatchObject({ number: 1, place: { what: "goal", x: 500 } });
    for (let x = 520; x < 900; x += 20) {
      w.job = job([["goal", x, 0]]);
      calls.look(w);
    }
    expect(calls).toMatchObject({ number: 1, place: { x: 880 } });
    w.job = job([["drop", -600, 0]]);
    calls.look(w);
    expect(calls).toMatchObject({ number: 2, place: { what: "drop" } });
    // Another one of the same kind, far from the last.
    w.job = job([["drop", 600, 0]]);
    calls.look(w);
    expect(calls.number).toBe(3);
  });

  test("is no news for who stands there already, and is gone when they get there", () => {
    const w = world({ job: job([["door", 20, 0]]) });
    const calls = new JobCalls();
    calls.look(w);
    expect(calls).toMatchObject({ number: 0, place: null });
    w.job = job([["drop", 400, 0]]);
    calls.look(w);
    expect(calls).toMatchObject({ number: 1, place: { what: "drop" } });
    w.hero.x = 385;
    calls.look(w);
    expect(calls).toMatchObject({ number: 1, place: null });
    w.job = null;
    calls.look(w);
    expect(calls).toMatchObject({ number: 1, place: null });
  });
});
