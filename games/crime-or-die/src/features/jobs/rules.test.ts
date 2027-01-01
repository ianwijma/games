/**
 * The crew of a job, its clock and its pay, on paper: a town with only what `Jobs` asks of it, and a job that does what a test says. How a
 * real one goes is in `cashvan.test.ts` and the test of each. Each check stands right where something just counts and just does not.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import { Jobs } from "./rules";
import { CashVan } from "./rules-cashvan";
import { TICK } from "./rules-consts";
import type { Running } from "./rules-def";
import type { JobId, JobNow, JobSight } from "./types";

const [ID, OTHER]: JobId[] = ["slow-money", "snow-day"] as const;
const SIGHT = { loaded: 3 } as JobSight;
const CAR = { v: 1 } as unknown as Loose;

beforeEach(() => {
  // The real van needs a city to begin in.
  const van = CashVan.prototype as unknown as Record<"begins" | "dropOff", () => unknown>;
  vi.spyOn(van, "begins").mockReturnValue({ x: 0, y: 0, dir: 0 });
  vi.spyOn(van, "dropOff").mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** So many people in a town without a city. */
function paper(many = 2) {
  const guests = Array.from(
    { length: many },
    (_, k) => ({ id: `p${k}`, hero: { x: k, y: 10 * k } }) as unknown as Guest,
  );
  const town = {
    ...{ now: 100, guests, flow: { city: { code: "ABCDEF" } } },
    ...{ earn: vi.fn(), free: () => ({}), systems: { desk: { policed: () => true } } },
  };
  const jobs = new Jobs(town as unknown as Town);
  return { jobs, town, guests, all: [...guests] as [Guest, Guest, Guest, Guest] };
}
/** All of them are in, and it goes on. From here on the job says what the test wants. */
function goesOn(many = 2) {
  const own = paper(many);
  for (const who of own.guests) own.jobs.join(who, ID as JobId);
  const run = {
    ...{ step: "stop", brought: 0, lost: 0, got: 0, done: false, locked: 7 },
    ...{ tick: vi.fn(), sight: vi.fn(() => SIGHT), does: vi.fn(), loses: vi.fn(), end: vi.fn() },
    ...{ has: vi.fn(() => true), keeps: vi.fn(() => true), drives: vi.fn(() => ({ gas: 1 })) },
  };
  Object.assign(own.jobs, { run: run as unknown as Running });
  const now = own.jobs.now as JobNow;
  own.jobs.fresh = false;
  return { ...own, run, now };
}
/** One look of the town at the job. */
const looks = (jobs: Jobs) => {
  Object.assign(jobs, { wait: 0 });
  jobs.step();
};

describe("somebody asks who is in", () => {
  test("it waits for the others, with what there is in it for two", () => {
    const { jobs, all } = paper(3);
    expect([jobs.now, jobs.fresh]).toEqual([null, true]);
    jobs.fresh = false;
    expect(jobs.join(all[0], ID as JobId)).toBe(true);
    expect(jobs.now).toEqual({
      ...{ id: ID, crew: ["p0"], phase: "asks", until: 140, step: "find" },
      ...{ total: 7, enough: 4, safe: 1600, pay: 2800, brought: 0, lost: 0, got: 0, each: 0 },
    });
    expect([jobs.fresh, jobs.members]).toEqual([true, [all[0]]]);
    // It did not begin, so there is nothing to see.
    expect(jobs.sight(all[0])).toBeNull();
  });
  test("each who comes is news, and changes what there is in it from three on", () => {
    const { jobs, all } = paper(4);
    jobs.join(all[0], ID as JobId);
    jobs.fresh = false;
    expect(jobs.join(all[1], ID as JobId)).toBe(true);
    expect(jobs.fresh).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "asks", crew: ["p0", "p1"], total: 7, pay: 2800 });
    jobs.join(all[2], ID as JobId);
    expect(jobs.now).toMatchObject({ phase: "asks", crew: ["p0", "p1", "p2"], total: 8 });
    // The last one of the city: nobody is left to wait for.
    jobs.join(all[3], ID as JobId);
    expect(jobs.now).toMatchObject({ phase: "on", total: 9, enough: 6, safe: 2640, pay: 3960 });
  });
  test("not twice, not for another one meanwhile, and nothing changes then", () => {
    const { jobs, all } = paper(3);
    jobs.join(all[0], ID as JobId);
    jobs.fresh = false;
    expect(jobs.join(all[0], ID as JobId)).toBe(false);
    expect(jobs.join(all[1], OTHER as JobId)).toBe(false);
    expect([jobs.now?.crew, jobs.members, jobs.fresh]).toEqual([["p0"], [all[0]], false]);
  });
  test("somebody without a name can too", () => {
    const { jobs, town } = paper(0);
    const [who, more] = [{ hero: { x: 0, y: 0 } }, { id: "p1", hero: { x: 0, y: 0 } }] as Guest[];
    town.guests.push(who as Guest, more as Guest, {} as Guest);
    jobs.join(who as Guest, ID as JobId);
    jobs.join(more as Guest, ID as JobId);
    expect(jobs.now?.crew).toEqual(["", "p1"]);
    jobs.leave(who as Guest);
    expect(jobs.now?.crew).toEqual(["p1"]);
  });
  test("only one of the cards of today", () => {
    const { jobs, all, town } = paper(3);
    const { desk } = town.systems;
    desk.policed = () => false;
    expect(jobs.join(all[0], "reality-check")).toBe(false);
    expect(jobs.now).toBeNull();
    desk.policed = () => true;
    expect(jobs.join(all[0], "reality-check")).toBe(true);
  });
  test("one that rests, or was done today, does not begin", () => {
    const { jobs, all, town } = paper(3);
    Object.assign(jobs, { back: { id: ID, at: 101 } });
    expect([jobs.rests, jobs.shut(ID as JobId)]).toEqual([ID, "rests"]);
    expect(jobs.join(all[0], ID as JobId)).toBe(false);
    town.now = 101;
    expect([jobs.rests, jobs.shut(ID as JobId)]).toEqual([null, null]);
    jobs.quota = 5000;
    jobs.done = [ID as JobId];
    expect(jobs.shut(ID as JobId)).toBe("done");
    expect(jobs.join(all[0], ID as JobId)).toBe(false);
  });
});

describe("it begins", () => {
  test("when two of them do not want to wait, and not for who is not in it", () => {
    const { jobs, all, town } = paper(4);
    expect(jobs.go(all[0])).toBe(false);
    jobs.join(all[0], ID as JobId);
    expect(jobs.go(all[0])).toBe(false);
    jobs.join(all[1], ID as JobId);
    expect(jobs.go(all[2])).toBe(false);
    [jobs.fresh, town.now] = [false, 120];
    expect(jobs.go(all[1])).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "on", until: 120 + 840, total: 7, step: "find" });
    expect([jobs.done, jobs.fresh]).toEqual([[ID], true]);
    // It goes on already.
    expect(jobs.go(all[1])).toBe(false);
  });
  test("alone only as a test, and then with what there is for one", () => {
    const { jobs, all } = paper(3);
    jobs.join(all[0], ID as JobId);
    expect(jobs.go(all[1], true)).toBe(false);
    expect(jobs.go(all[0], true)).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "on", total: 6, enough: 4 });
  });
  test("by itself after forty seconds, with who is in by then", () => {
    const { jobs, all, town } = paper(3);
    jobs.join(all[0], ID as JobId);
    jobs.join(all[1], ID as JobId);
    town.now = 139.9;
    looks(jobs);
    expect(jobs.now?.phase).toBe("asks");
    town.now = 140;
    looks(jobs);
    expect(jobs.now?.phase).toBe("on");
  });
  test("and with nobody else it never was", () => {
    const { jobs, all, town } = paper(3);
    jobs.join(all[0], ID as JobId);
    jobs.fresh = false;
    town.now = 140;
    looks(jobs);
    expect([jobs.now, jobs.fresh, jobs.done, jobs.rests]).toEqual([null, true, [], null]);
  });
  test("who comes later is in it, and what there is to bring stays", () => {
    const { jobs, all } = paper(3);
    jobs.join(all[0], ID as JobId);
    jobs.join(all[1], ID as JobId);
    jobs.go(all[0]);
    jobs.fresh = false;
    expect(jobs.join(all[2], ID as JobId)).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "on", crew: ["p0", "p1", "p2"], total: 7, pay: 2800 });
    expect([jobs.fresh, jobs.done]).toEqual([true, [ID]]);
  });
});

describe("what there is in it", () => {
  /** What two of them would get for all of it. */
  const paysOf = (change: Partial<Jobs>, shared: object | null = null) => {
    const { jobs, town, all } = paper(3);
    Object.assign(town, { shared });
    Object.assign(jobs, change);
    jobs.join(all[0], ID as JobId);
    return jobs.now?.pay;
  };
  test("follows from the quota, or from a first day for who roams free", () => {
    expect(paysOf({ quota: 10_000 })).toBe(4480);
    expect(paysOf({})).toBe(2800);
    expect(paysOf({ firstDay: (crew) => 4000 * crew })).toBe(3570);
  });
  test("is less for the second job of a day, and never less for who roams free", () => {
    expect(paysOf({ quota: 10_000, done: ["swing-shift"] })).toBe(2730);
    expect(paysOf({ done: ["swing-shift"] })).toBe(2800);
  });
  test("is more with better contacts", () => {
    expect(paysOf({ quota: 10_000 }, { cars: 1, jobs: 3, damage: 2 })).toBe(5880);
  });
  test("a day says how much, and which cards there are", () => {
    const { jobs } = paper();
    const first = () => 1;
    jobs.today({ quota: 700, nr: 4, first } as unknown as Parameters<Jobs["today"]>[0]);
    expect([jobs.quota, jobs.day, jobs.firstDay]).toEqual([700, 4, first]);
  });
  test("a first day asks a quarter more for each of them, until somebody says otherwise", () => {
    expect([1, 2, 5].map(paper().jobs.firstDay)).toEqual([5000, 6250, 10_000]);
  });
});

describe("while it goes on", () => {
  test("the town looks at it ten times a second", () => {
    const { jobs, run } = goesOn();
    // The first time at once.
    jobs.step();
    expect(run.tick).toHaveBeenCalledTimes(1);
    run.tick.mockClear();
    Object.assign(jobs, { wait: 0 });
    const many = Math.round(1 / STEP);
    for (let k = 0; k < many; k++) jobs.step();
    expect(Math.abs(run.tick.mock.calls.length - 1 / TICK)).toBeLessThanOrEqual(1);
  });
  test("everybody hears of what changed, and of nothing else", () => {
    const { jobs, run, now } = goesOn();
    looks(jobs);
    // It was at another step before.
    expect([jobs.fresh, now.step]).toEqual([true, "stop"]);
    jobs.fresh = false;
    looks(jobs);
    expect(jobs.fresh).toBe(false);
    for (const change of [{ step: "open" }, { got: 2 }, { lost: 1 }, { brought: 1 }]) {
      Object.assign(run, change);
      looks(jobs);
      expect([jobs.fresh, now], JSON.stringify(change)).toMatchObject([true, change]);
      jobs.fresh = false;
    }
    expect(jobs.now?.phase).toBe("on");
  });
  test("each piece pays everybody the same part of all, where they are", () => {
    const { jobs, town, all, now } = goesOn(3);
    Object.assign(now, { pay: 2200, total: 7 });
    jobs.pays();
    jobs.pays();
    expect(now.each).toBe(208);
    expect(town.earn.mock.calls.slice(3)).toEqual(
      all.map(({ hero }, k) => [all[k], 104, hero.x, hero.y, true]),
    );
    expect(town.earn).toHaveBeenCalledTimes(6);
  });
  test("who left gets nothing more, and the others share that", () => {
    const { jobs, town, all, now } = goesOn(3);
    Object.assign(now, { pay: 2200, total: 7 });
    jobs.pays();
    jobs.leave(all[1]);
    jobs.pays();
    expect(town.earn.mock.calls.map(([who, much]) => [who.id, much])).toEqual([
      ...[
        ["p0", 104],
        ["p1", 104],
        ["p2", 104],
      ],
      ...[
        ["p0", 157],
        ["p2", 157],
      ],
    ]);
    expect(now.each).toBe(261);
  });
  test("somebody alone with one piece gets all of it", () => {
    const { jobs, now } = goesOn(1);
    Object.assign(now, { pay: 1000, total: 1 });
    jobs.pays();
    expect(now.each).toBe(1000);
  });
  test("without a job nobody is paid", () => {
    const { jobs, town } = paper();
    jobs.pays();
    expect(town.earn).not.toHaveBeenCalled();
  });
  test("only who is in it sees it, and can do something", () => {
    const { jobs, run, all, guests } = goesOn(2);
    const other = { id: "x" } as Guest;
    guests.push(other);
    expect([jobs.sight(all[1]), jobs.sight(other)]).toEqual([SIGHT, null]);
    jobs.does(other, "work");
    expect(run.does).not.toHaveBeenCalled();
    jobs.does(all[1], "work");
    jobs.does(all[0], "take", false);
    expect(run.does.mock.calls).toEqual([
      [all[1], "work", true],
      [all[0], "take", false],
    ]);
  });
  test("what it says about a car, and nothing without a job", () => {
    const { jobs } = goesOn();
    expect([jobs.has(CAR), jobs.keeps(CAR), jobs.locked]).toEqual([true, true, 7]);
    expect(jobs.wishOf(CAR)).toEqual({ gas: 1 });
    const none = paper().jobs;
    expect([none.has(CAR), none.keeps(CAR), none.locked]).toEqual([false, false, 0]);
    expect(none.wishOf(CAR)).toEqual(HANDS_OFF);
  });
  test("the dice are other ones every time, and the same on every device", () => {
    const [one, two] = [paper(), paper()];
    const thrown = [one.jobs.dice(), one.jobs.dice(), one.jobs.dice()];
    expect(thrown.map((n) => n.toFixed(6))).toEqual(["0.587614", "0.490057", "0.594919"]);
    expect([two.jobs.dice(), two.jobs.dice(), two.jobs.dice()]).toEqual(thrown);
    two.town.now = 100.1;
    expect(two.jobs.dice()).not.toBe(one.jobs.dice());
  });
});

describe("somebody leaves", () => {
  test("the others go on, and the job hears who it was", () => {
    const { jobs, run, all, now } = goesOn(3);
    jobs.leave(all[1]);
    expect([now.crew, jobs.members]).toEqual([
      ["p0", "p2"],
      [all[0], all[2]],
    ]);
    expect([run.loses.mock.calls, jobs.fresh, now.phase]).toEqual([[[all[1]]], true, "on"]);
    jobs.fresh = false;
    jobs.leave(all[1]);
    expect([run.loses.mock.calls.length, jobs.fresh]).toEqual([1, false]);
  });
  test("who is not in the city any more is not in the crew either", () => {
    const { jobs, all, town, now } = goesOn(3);
    town.guests.splice(1, 1);
    looks(jobs);
    expect([now.crew, now.phase]).toEqual([["p0", "p2"], "on"]);
    expect(jobs.members).toEqual([all[0], all[2]]);
  });
  test("with the last one it is over", () => {
    const { jobs, run, all, now } = goesOn(2);
    jobs.leave(all[0]);
    expect(run.end).not.toHaveBeenCalled();
    jobs.leave(all[1]);
    expect([now.phase, run.end.mock.calls.length]).toEqual(["over", 1]);
  });
  test("who goes out of the city while it still waits is not in it", () => {
    const { jobs, all, town } = paper(4);
    for (const who of all.slice(0, 3)) jobs.join(who, ID as JobId);
    town.guests.splice(1, 1);
    looks(jobs);
    expect([jobs.now?.phase, jobs.now?.crew]).toEqual(["asks", ["p0", "p2"]]);
    expect(jobs.members).toEqual([all[0], all[2]]);
  });
  test("the day ends while it still waits: nobody asks any more, and it does not count", () => {
    const { jobs, all } = paper(3);
    jobs.join(all[0], ID as JobId);
    jobs.join(all[1], ID as JobId);
    jobs.fresh = false;
    jobs.stop();
    expect([jobs.now, jobs.fresh, jobs.done, jobs.rests]).toEqual([null, true, [], null]);
  });
  test("without a job nothing happens", () => {
    const { jobs, all } = paper();
    jobs.fresh = false;
    jobs.leave(all[0]);
    jobs.stop();
    looks(jobs);
    expect([jobs.now, jobs.fresh]).toEqual([null, false]);
  });
});

describe("the end", () => {
  test("nothing is left to do: it stays on the screen for nine seconds, and then it is gone", () => {
    const { jobs, run, now, town } = goesOn();
    looks(jobs);
    expect(now.phase).toBe("on");
    run.done = true;
    looks(jobs);
    expect(now).toMatchObject({ phase: "over", until: 109 });
    expect([run.end.mock.calls.length, jobs.fresh]).toEqual([1, true]);
    // The car is one as every other.
    expect([jobs.has(CAR), jobs.locked]).toEqual([false, 0]);
    jobs.fresh = false;
    town.now = 108.9;
    looks(jobs);
    expect([jobs.now, jobs.members.length, jobs.fresh]).toEqual([now, 2, false]);
    town.now = 109;
    looks(jobs);
    expect([jobs.now, jobs.members, jobs.fresh]).toEqual([null, [], true]);
  });
  // The ship has twenty: see `hijack.test.ts`.
  test("fourteen minutes is all there is", () => {
    const { jobs, now, town } = goesOn();
    expect(now.until).toBe(100 + 840);
    town.now = 939.9;
    looks(jobs);
    expect(now.phase).toBe("on");
    town.now = 940;
    looks(jobs);
    expect(now.phase).toBe("over");
  });
  test("the day ends, once", () => {
    const { jobs, run, now, town } = goesOn();
    jobs.stop();
    expect([now.phase, now.until]).toEqual(["over", 109]);
    town.now = 105;
    jobs.stop();
    expect([now.until, run.end.mock.calls.length]).toEqual([109, 1]);
  });
  test("which of those of today they passed, until they do it again and do not", () => {
    const { jobs, now, all } = goesOn();
    Object.assign(now, { brought: 4 });
    jobs.stop();
    expect(jobs.won).toEqual([ID]);
    // A new day.
    jobs.done = [];
    expect(jobs.won).toEqual([]);
    Object.assign(jobs, { back: null });
    for (const who of all) if (who) jobs.join(who, ID as JobId);
    expect([jobs.now?.phase, jobs.won]).toEqual(["on", [ID]]);
    jobs.stop();
    expect(jobs.won).toEqual([]);
  });
  test("then it rests for two minutes, and another one can begin at once", () => {
    const { jobs, town, all } = goesOn();
    jobs.stop();
    expect([jobs.rests, jobs.shut(ID as JobId)]).toEqual([ID, "rests"]);
    expect(jobs.join(all[0], "swing-shift")).toBe(true);
    expect(jobs.now).toMatchObject({ id: "swing-shift", phase: "asks", crew: ["p0"] });
    town.now = 219.9;
    expect(jobs.rests).toBe(ID);
    town.now = 220;
    expect(jobs.rests).toBeNull();
  });
});
