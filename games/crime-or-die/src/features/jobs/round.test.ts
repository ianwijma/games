/**
 * The jobs of the group in a round (rows 402 to 405): what the town hears of the day, what everybody hears of a job, and who may ask for
 * what. How a job itself goes: `cashvan.test.ts` and the test of each. On a page and with a real city: `together.test.ts`.
 */
import { GameError } from "@games/game";
import { describe, expect, test, vi } from "vitest";
import { quotaOf } from "../../play/quota";
import { tidyConfig } from "../../room/config";
import { about, HOMES, TestDay, twoHomes } from "../../room/testday";
import { todayOf } from "./round";
import { type JobId, type JobNow, NO_JOBS } from "./types";

const ID: JobId = "compact-cars";
const NOW: JobNow = {
  ...{ id: ID, crew: ["bo"], phase: "on", until: 60, step: "yard", total: 6, enough: 4 },
  ...{ brought: 1, lost: 0, got: 0, safe: 400, pay: 600, each: 50 },
};
/** The jobs of the town of a round, as something a test can say. */
function working(mode: "roam" | "quota" = "roam") {
  const day = new TestDay({ mode });
  if (mode === "quota") day.begins();
  else {
    day.arrives();
    day.goes(2);
  }
  return { day, jobs: day.live.town.systems.jobs };
}
/** Puts these on the jobs, whatever they say of it themselves. */
const pretends = (jobs: object, all: Record<string, unknown>) => {
  for (const [name, value] of Object.entries(all)) {
    Object.defineProperty(jobs, name, { value, configurable: true, writable: true });
  }
};

describe("what the town hears of the day", () => {
  test("with days: which one it is, and what it asks for", () => {
    const { day, jobs } = working("quota");
    expect([jobs.quota, jobs.day]).toEqual([day.run.quota, 1]);
    Object.assign(day.run, { quota: 7777, day: 4 });
    day.goes();
    expect([jobs.quota, jobs.day]).toEqual([7777, 4]);
  });

  test("without days: neither, and what a first day would ask of so many", () => {
    const { day, jobs } = working();
    expect([jobs.quota, jobs.day]).toEqual([null, null]);
    // The game says it, whatever they think of it themselves.
    jobs.firstDay = () => 0;
    day.goes();
    for (const crew of [1, 2, 5]) {
      expect(jobs.firstDay(crew)).toBe(quotaOf(1, crew, tidyConfig({})));
    }
    expect([jobs.firstDay(1), jobs.firstDay(3)]).toEqual([5000, 7500]);
  });

  test("where the day begins: that says who stands close. Who roams free is at the first safehouse", () => {
    const day = new TestDay({ mode: "quota" }, twoHomes());
    const { head, live } = day;
    const homeOf = (place: number | null) =>
      todayOf(live.city, { ...head, run: place === null ? null : { day: 2, place } }).home;
    expect([null, 0, 1].map(homeOf)).toEqual([HOMES[0], HOMES[0], HOMES[1]]);
    // A place that this city does not have.
    expect(homeOf(7)).toEqual(HOMES[0]);
  });
});

describe("what everybody hears", () => {
  test("how a job stands, with its clock as that of the city", () => {
    const { day, jobs } = working();
    expect(about(day.goes(3), "jobs")).toEqual([]);
    const { town } = day.live;
    pretends(jobs, { now: { ...NOW, until: town.now + 100 }, won: [], rests: null, step() {} });
    jobs.done = [ID];
    jobs.fresh = true;
    const events = about(day.goes(), "jobs");
    expect(events).toHaveLength(1);
    const { now, ...rest } = day.head.jobs;
    expect(events[0]?.jobs).toBe(day.head.jobs);
    expect(rest).toEqual({ done: [ID], won: [], rests: null });
    // The clock of the town began at another moment than that of the city.
    const left = (jobs.now?.until ?? 0) - town.now;
    expect((now?.until ?? 0) - day.live.time).toBeCloseTo(left, 6);
    expect({ ...now, until: 60 }).toEqual(NOW);
    expect(jobs.fresh).toBe(false);
    // Lists of its own: what the town does with its own says nothing to anybody.
    expect(now?.crew).not.toBe(jobs.now?.crew);
    expect(rest.done).not.toBe(jobs.done);
    expect(about(day.goes(3), "jobs")).toEqual([]);
  });

  test("which one is not back yet, without any other news", () => {
    const { day, jobs } = working();
    pretends(jobs, { rests: ID });
    expect(about(day.goes(), "jobs").map((e) => e.jobs)).toEqual([{ ...NO_JOBS, rests: ID }]);
    expect(about(day.goes(), "jobs")).toEqual([]);
    pretends(jobs, { rests: null });
    expect(about(day.goes(), "jobs").map((e) => e.jobs.rests)).toEqual([null]);
  });

  test("the last word of a tick is about the jobs, after the run and the garage", () => {
    const { day, jobs } = working("quota");
    jobs.fresh = true;
    day.run.wallet = 9000;
    day.live.bought.push(5);
    day.live.deals.push({ by: "bo", place: 0, deal: { what: "buy", stock: 0 } });
    // It takes the place of a parked one.
    day.live.sendsOut = () => {
      day.live.log.push(["thing:5", 1, 2]);
    };
    const kinds = about(day.goes(), "run", "garage", "jobs", "took").map((e) => e.k);
    expect(kinds.filter((k) => k !== "took")).toEqual(["run", "run", "garage", "jobs"]);
    // Only what is gone because of it comes after that.
    expect(kinds.slice(-2)).toEqual(["jobs", "took"]);
  });
});

test("when the day is over, so is what they were doing", () => {
  const { day, jobs } = working("quota");
  const stop = vi.spyOn(jobs, "stop");
  day.goes(2);
  expect(stop).not.toHaveBeenCalled();
  day.ends();
  expect(stop).toHaveBeenCalled();
  const free = working();
  const never = vi.spyOn(free.jobs, "stop");
  free.day.goes(2);
  expect(never).not.toHaveBeenCalled();
});

test("which were done today the town hears once, from the save", () => {
  const day = new TestDay({ mode: "quota" });
  const saved = [ID];
  day.head.jobs = { ...NO_JOBS, done: saved };
  day.goes();
  const { jobs } = day.live.town.systems;
  expect(jobs.done).toEqual([ID]);
  // A list of its own: neither that of the save, nor the one that everybody heard of since.
  expect(jobs.done).not.toBe(saved);
  expect(jobs.done).not.toBe(day.head.jobs.done);
  jobs.done = [];
  day.goes();
  expect(jobs.done).toEqual([]);
});

describe("somebody asks", () => {
  /** What the town was asked, and what it answers to that. */
  function asked(mode: "roam" | "quota" = "roam", more: Record<string, unknown> = {}) {
    const { day, jobs } = working(mode);
    const [join, go, leave] = [vi.fn(() => true), vi.fn(() => true), vi.fn()];
    pretends(jobs, { join, go, leave, now: null, ...more });
    const mayAsk = vi.fn(() => true);
    day.live.mayAsk = mayAsk;
    const bo = day.guest("bo");
    const asks = (what: "join" | "leave" | "go" | "alone", id = "bo") =>
      day.asks(id, { type: "job", id: ID, what });
    return { day, bo, join, go, leave, mayAsk, asks };
  }

  test("to join: only where it begins, as long as nobody began it", () => {
    const { bo, join, go, mayAsk, asks } = asked();
    expect(asks("join")).toEqual([]);
    expect([join.mock.calls, go.mock.calls]).toEqual([[[bo, ID]], []]);
    expect(mayAsk.mock.calls).toEqual([["bo", ID]]);
    mayAsk.mockReturnValue(false);
    expect(() => asks("join")).toThrow(new GameError("Go there first"));
    expect(() => asks("alone")).toThrow(new GameError("Go there first"));
    expect(join).toHaveBeenCalledTimes(1);
  });

  test("to join one that goes on: from anywhere, and not when it is another one or over", () => {
    const joins = (now: Partial<JobNow>) => {
      const { join, mayAsk, asks } = asked("roam", { now: { ...NOW, ...now } });
      mayAsk.mockReturnValue(false);
      try {
        asks("join");
      } catch (e) {
        expect(e).toEqual(new GameError("Go there first"));
      }
      return join.mock.calls.length;
    };
    expect([joins({}), joins({ phase: "asks" })]).toEqual([1, 1]);
    expect([joins({ phase: "over" }), joins({ id: "swing-shift" })]).toEqual([0, 0]);
  });

  test("to go alone: they join and it begins", () => {
    const { bo, join, go, asks } = asked();
    asks("alone");
    expect([join.mock.calls, go.mock.calls]).toEqual([[[bo, ID]], [[bo, true]]]);
    join.mockReturnValue(false);
    expect(() => asks("alone")).toThrow(new GameError("Not now"));
    expect(go).toHaveBeenCalledTimes(1);
  });

  test("to go without the rest, wherever they are", () => {
    const { bo, join, go, mayAsk, asks } = asked();
    mayAsk.mockReturnValue(false);
    asks("go");
    expect([join.mock.calls, go.mock.calls]).toEqual([[], [[bo]]]);
    go.mockReturnValue(false);
    expect(() => asks("go")).toThrow(new GameError("Not now"));
  });

  test("to leave it, always by day", () => {
    const { bo, join, go, leave, mayAsk, asks } = asked("quota");
    mayAsk.mockReturnValue(false);
    asks("leave");
    expect([leave.mock.calls, join.mock.calls, go.mock.calls]).toEqual([[[bo]], [], []]);
  });

  test("nothing at night, and nothing for who is not in the city", () => {
    const { day, join, leave, asks } = asked("quota");
    expect(() => asks("join", "ghost")).toThrow(new GameError("Not now"));
    day.ends();
    expect(() => asks("join")).toThrow(new GameError("Not now"));
    expect(() => asks("leave")).toThrow(new GameError("Not now"));
    expect([join.mock.calls, leave.mock.calls]).toEqual([[], []]);
  });
});
