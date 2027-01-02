/** A land that a worker makes: see `landhelp.ts`, and `viewlands.ts` that asks for it. With a real worker: `room/helper.test.ts`. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { Assembly, makeCity, stepsOf } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import type { Land } from "../map/land";
import { KnownLand, landsOf } from "../map/lands";
import { withoutQuays, withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City, Step } from "../map/types";
import { PLAIN } from "../play/testspot";
import { type LandHelp, type LandJob, type LandMade, landMade, listsFor } from "./landhelp";
import { Studio } from "./testview";
import { dropLands } from "./viewlands";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const STILL = { "show-cars": false, "time-of-day": 13 };
let studio: Studio;
beforeAll(() => {
  vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
  const small = { "island-count": 1, "hub-size": 2.5 };
  studio = new Studio(makeCity({ ...defaults(), ...PLAIN, ...small, seed: "h" }));
});
afterAll(() => {
  studio.close();
  vi.unstubAllEnvs();
});

/** A worker that waits until the test says that it is done. */
class Slow implements LandHelp {
  readonly asked: { job: LandJob; hears: (m: LandMade) => void; fails: (why: string) => void }[] =
    [];
  /** All that it was ever asked. */
  readonly all: LandJob["of"][] = [];
  /** And the plan that came along with each of those. */
  readonly plans: LandJob["plan"][] = [];
  rested = 0;
  ask(job: LandJob, hears: (m: LandMade) => void, fails: (why: string) => void) {
    const own = { job, hears, fails };
    this.asked.push(own);
    this.all.push(job.of);
    this.plans.push(job.plan);
    return () => {
      const at = this.asked.indexOf(own);
      if (at >= 0) this.asked.splice(at, 1);
    };
  }
  rests() {
    this.rested++;
  }
  /** It does what it was asked first, or so many of those. */
  does(many = 1) {
    for (const { job, hears } of this.asked.splice(0, many)) hears(landMade(job));
  }
}

/** Every test has a jungle of its own, or its plan is there from the one before it. */
let seed = 100;
let slow: Slow;
let jungle: KnownLand;
const view = () => studio.view;
beforeEach(() => {
  const { city } = studio.view;
  if (!city) throw new Error("There is no city");
  const all = landsOf(city);
  all.all.length = 0;
  jungle = all.join({ ...jungleBy(city), seed: ++seed }, jungleMaker);
  studio.forgets();
  slow = new Slow();
});
afterEach(() => {
  dropLands(studio.view);
  studio.view.shores.help = null;
});
const over = (x: number, y: number, height = 60) => {
  studio.over(0, 0, height, STILL);
  // The studio has pictures that are whole at once, and here they are as in the game. That begins in the city.
  studio.view.spare = 4;
  studio.view.shores.help = slow;
  picture();
  const at = { x: jungle.land.middle.x + x, y: jungle.land.middle.y + y };
  Object.assign(studio.view.camera, at);
  studio.view.shores.was = at;
};
const picture = () => studio.run(0.05);
/** Pictures, and a worker that is done with one thing in each of them, until it has nothing to do. */
function settles() {
  for (let k = 0; k < 200; k++) {
    picture();
    if (slow.asked.length === 0) return;
    slow.does();
  }
  throw new Error("It never stops asking");
}

describe("what a worker makes of a land", () => {
  test("is what the page makes of it, to the last bit", () => {
    const { land } = jungle;
    const own = new KnownLand(land, jungleMaker);
    const squares = [0, 2, 5].map((level) => ({ level, i: 1, j: -1 }));
    for (const of of [4, ...squares])
      expect(landMade({ land, of })).toEqual({ lists: listsFor(own, of) });
    expect(landMade({ land, of: "plan" })).toEqual({ plan: jungleMaker.plan(land) });
    // Another land after it, and this one again.
    const other = { ...land, seed: land.seed + 5000 };
    expect(landMade({ land: other, of: 4 })).not.toEqual(landMade({ land, of: 4 }));
    expect(landMade({ land, of: 4 })).toEqual({ lists: listsFor(own, 4) });
  });

  test("a worker says so when it does not know a land", () => {
    expect(() => landMade({ land: { ...jungle.land, key: "moon" }, of: "plan" })).toThrow("moon");
  });
});

describe("a page with a worker", () => {
  test("makes nothing itself, and has the same on its card in the end", () => {
    over(600, 500);
    picture();
    picture();
    // The plan comes first: nothing else can be asked without it, and the page waits for it.
    expect(slow.all).toEqual(["plan"]);
    expect([jungle.isPlanned, view().shores.seen.length]).toEqual([false, 0]);
    settles();
    expect(jungle.isPlanned).toBe(true);
    const helped = view().shores.seen.length;
    const keys = [...(view().shores.lands.get(jungle.land.key)?.pieces.keys() ?? [])].sort();
    expect(helped).toBeGreaterThan(1);
    const told = studio.shoot().calls;
    dropLands(view());
    view().shores.help = null;
    for (let k = 0; k < 20; k++) picture();
    const own = view().shores.lands.get(jungle.land.key);
    expect([...(own?.pieces.keys() ?? [])].sort()).toEqual(keys);
    expect(view().shores.seen.length).toBe(helped);
    expect(studio.shoot().calls.length).toBe(told.length);
  });

  test("gives its plan along when it had to make that itself: with the first question, and not again", () => {
    const { plan } = jungle;
    over(600, 500);
    settles();
    expect(slow.plans.length).toBeGreaterThan(2);
    expect(slow.plans[0]).toBe(plan);
    expect(slow.plans.slice(1).every((p) => p === undefined)).toBe(true);
    expect(slow.all).not.toContain("plan");
  });

  test("asks two things at once at most, and what is closest to the camera first", () => {
    over(600, 500, 200);
    picture();
    slow.does();
    const { middle } = jungle.land;
    const gapOf = (of: LandJob["of"]) => {
      if (typeof of !== "object") return Number.NaN;
      const size = 128 * 2 ** of.level;
      const { camera } = view();
      const [x, y] = [middle.x + (of.i + 0.5) * size, middle.y + (of.j + 0.5) * size];
      return Math.hypot(x - camera.x, y - camera.y);
    };
    for (let k = 0; k < 60 && !slow.all.includes(4); k++) {
      picture();
      expect(slow.asked.length).toBeLessThanOrEqual(2);
      slow.does();
    }
    // All pieces on the screen, and only then how it looks from far away.
    const gaps = slow.all.slice(1, slow.all.indexOf(4)).map(gapOf);
    expect(gaps.length).toBeGreaterThan(2);
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b));
  });

  test("puts two pieces on the card in one picture at most", () => {
    over(600, 500, 200);
    picture();
    slow.does();
    const many = () => view().shores.lands.get(jungle.land.key)?.pieces.size ?? 0;
    let before = many();
    for (let k = 0; k < 12; k++) {
      picture();
      slow.does(2);
      const now = many();
      expect(now - before).toBeLessThanOrEqual(2);
      before = now;
    }
  });

  test("asks for what comes next before it is on the screen, on the side where the camera goes", () => {
    over(600, 500);
    settles();
    const before = slow.all.length;
    // To the east, at 30 m/s with these pictures, until the second column of pieces is on its way.
    const known = () => view().shores.lands.get(jungle.land.key);
    for (let k = 0; k < 400; k++) {
      const { camera } = view();
      Object.assign(camera, { x: camera.x + 1.5 });
      picture();
      // Nothing was ever missing on the screen, so the rough look was never under it.
      expect(view().shores.seen).not.toContain(known()?.far?.part);
      slow.does(2);
    }
    const asked = slow.all.slice(before).flatMap((of) => (typeof of === "object" ? [of] : []));
    expect(asked.length).toBeGreaterThan(3);
    // Every one of them to the east of where they began, and none of them twice.
    for (const { level, i } of asked) expect((i + 1) * 128 * 2 ** level).toBeGreaterThan(600);
    expect(new Set(asked.map(({ i, j }) => `${i} ${j}`)).size).toBe(asked.length);
  });

  test("gets a land ready before somebody is there, and makes nothing for who is in the city", () => {
    const { reach } = jungle.land;
    over(-reach - 2200, 0);
    for (let k = 0; k < 5; k++) picture();
    expect(slow.all).toEqual([]);
    over(-reach - 1200, 0);
    settles();
    expect(slow.all).toEqual(["plan", 4]);
    expect([view().shores.seen, view().shores.hills]).toEqual([[], undefined]);
    expect(view().shores.lands.get(jungle.land.key)?.far).toBeTruthy();
  });

  test("says when nobody is close to any land any more: once, and not before", () => {
    over(600, 500);
    settles();
    expect(slow.rested).toBe(0);
    Object.assign(view().camera, { x: 0, y: 0 });
    studio.run(8);
    expect([view().shores.lands.size, view().shores.coming.size, slow.rested]).toEqual([0, 0, 1]);
    studio.run(1);
    expect(slow.rested).toBe(1);
  });

  /** Another city comes in the place of this one, with this jungle beside it. */
  const changes = (more: Partial<Land>) => {
    const city = { ...withoutQuays(view().city as City) };
    // The view gets its harbours from there too, so this is the very city that it has after it.
    const next = landsOf(withQuays(city));
    next.all.length = 0;
    const known = next.join({ ...jungle.land, ...more }, jungleMaker);
    const steps = [...stepsOf(city)];
    const last = steps.pop() as Step;
    for (const step of steps) view().add(step);
    const meanwhile = view().shores.world?.all[0];
    const own = vi.spyOn(Assembly.prototype, "add").mockReturnValueOnce(city);
    view().add(last);
    own.mockRestore();
    return { known, meanwhile };
  };
  test("another city with the same land beside it: all of that land stays, and nothing is asked again", () => {
    over(600, 500);
    settles();
    const before = view().shores.lands.get(jungle.land.key);
    const pieces = [...(before?.pieces.values() ?? [])];
    const [asked, seen] = [slow.all.length, view().shores.seen.length];
    expect(seen).toBeGreaterThan(1);
    const { known, meanwhile } = changes({});
    // Also while that city was made, so it never blinks.
    expect(meanwhile).toBe(jungle);
    expect(view().shores.world?.all).toEqual([known]);
    Object.assign(view().camera, { x: known.land.middle.x + 600, y: 500, height: 60 });
    picture();
    expect(view().shores.lands.get(jungle.land.key)).toBe(before);
    expect([...(before?.pieces.values() ?? [])]).toEqual(pieces);
    expect([slow.all.length, view().shores.seen.length]).toEqual([asked, seen]);
  });
  test.each([
    ["seed", () => ({ seed: ++seed })],
    ["place", () => ({ middle: { x: jungle.land.middle.x + 840, y: 0 } })],
  ])("another city with a land of another %s: nothing of the old one stays", (_, more) => {
    over(600, 500);
    settles();
    picture();
    // Something of the old one is on its way.
    Object.assign(view().camera, { x: jungle.land.middle.x - 3000 });
    picture();
    expect(slow.asked.length).toBeGreaterThan(0);
    const before = slow.all.length;
    const { known } = changes(more());
    expect([view().shores.lands.size, view().shores.coming.size, slow.asked.length]).toEqual([
      ...[0, 0, 0],
    ]);
    const { middle } = known.land;
    Object.assign(view().camera, { x: middle.x + 600, y: 500, height: 60 });
    view().shores.was = { x: middle.x + 600, y: 500 };
    picture();
    expect(slow.all.slice(before)).toEqual(["plan"]);
    expect(slow.asked[0]?.job.land).toEqual(known.land);
    settles();
    expect(view().shores.lands.get(known.land.key)?.hills.from).toEqual(middle);
  });

  test("drops what nobody waits for, also when it was never done", () => {
    over(600, 500);
    picture();
    expect(slow.asked).toHaveLength(1);
    Object.assign(view().camera, { x: 0, y: 0 });
    studio.run(8);
    expect([slow.asked.length, view().shores.coming.size, slow.rested]).toEqual([0, 0, 1]);
  });

  test("does it itself from the moment that the worker cannot", () => {
    over(600, 500);
    picture();
    slow.does();
    picture();
    slow.asked[0]?.fails("no memory");
    expect([view().shores.help, view().shores.coming.size]).toEqual([null, 0]);
    for (let k = 0; k < 20; k++) picture();
    expect(view().shores.lands.get(jungle.land.key)?.pieces.size).toBeGreaterThan(1);
  });

  test("makes all of it here for a picture that has to be whole at once", () => {
    over(600, 500);
    view().spare = Number.POSITIVE_INFINITY;
    picture();
    expect(slow.all).toEqual([]);
    expect(view().shores.seen.length).toBeGreaterThan(1);
  });
});
