/**
 * What the jobs of the group say and pay, and which of them there are on which day, as it was on the day somebody stored it in
 * `jobcards.json`. Two devices that do not agree on this show another evening. A new job has no pins of its own here, but it changes which
 * cards there are on every day: that is the one thing to store again for it.
 */
import { describe, expect, test } from "vitest";
import { pinsIn } from "../../map/testpins";
import { ASKS, ENDS, LASTS } from "./rules";
import { GIVERS } from "./rules-givers";
import {
  A_DAY,
  AGAIN_PAYS,
  cardsOf,
  DEFS,
  dealOf,
  goalOf,
  JOB_IDS,
  JOBS,
  jobsOf,
  listOf,
  shutOf,
  stepSays,
} from "./rules-list";
import { ASKED, type JobId, type JobStep, NO_JOBS } from "./types";

const holds = pinsIn(new URL("./cards.json", import.meta.url));
/** Those with pins. */
const KNOWN = [
  ...["slow-money", "snow-day", "reality-check", "compact-cars", "ship-happens", "swing-shift"],
] as JobId[];
const CREWS = [1, 2, 3, 4, 5, 6, 7, 8];
/** What a first day asks of so many. */
const first = (crew: number) => 5000 * (1 + 0.25 * (crew - 1));

test("every job stands in the list once", () => {
  // The place of each is in `room/lists.test.ts`.
  expect(new Set(JOB_IDS).size).toBe(JOB_IDS.length);
  expect(Object.keys(JOBS)).toEqual([...JOB_IDS]);
  expect(Object.keys(GIVERS)).toEqual([...JOB_IDS]);
});

describe.each(KNOWN)("%s", (id) => {
  test("what is on its card, and how much there is to bring for one to eight", () => {
    const { loot, says, ...card } = JOBS[id];
    // The steps in their order: the app shows them like that.
    holds(`${id}: card`, { ...card, loot: CREWS.map(loot), says: Object.entries(says) });
  });
  test("who has it, what they say, and how they look", () => {
    holds(`${id}: giver`, GIVERS[id]);
  });
  test("what it pays for one to eight, the first time of a day and the second", () => {
    const pays = (again: boolean) =>
      CREWS.map((crew) => {
        const { total, enough, safe, pay } = dealOf(id, first(crew), again, crew);
        return `${enough} of ${total}: $${safe}, $${pay}`;
      });
    holds(`${id}: pays`, { first: pays(false), again: pays(true) });
  });
  test("its list in the app, at every step of it", () => {
    const signs = { done: "x", now: ">", next: "." };
    const steps = [null, ...(Object.keys(JOBS[id].says) as JobStep[])];
    const all = steps.map((step) => {
      const list = listOf(id, step).map((todo) => `${signs[todo.is]}${todo.step}`);
      return `${step}: ${list.join(" ")}`;
    });
    holds(`${id}: list`, all);
  });
});

test("a piece is worth five dollars at least", () => {
  expect(dealOf("slow-money", 1, false, 2)).toEqual({ total: 7, enough: 4, safe: 40, pay: 70 });
});

describe("the cards of a day", () => {
  /** Of forty days, each as the places in the list: `024`. */
  const daysOf = (code: string, police: boolean) =>
    Array.from({ length: 40 }, (_, k) =>
      cardsOf(code, k + 1, police)
        .map((id) => JOB_IDS.indexOf(id))
        .join(""),
    ).join(" ");
  test.each(["ABCDEF", "another city"])("in %s, with and without the police", (code) => {
    holds(`cards: ${code}`, { police: daysOf(code, true), none: daysOf(code, false) });
  });
  test("who roams free has all of them, and one of them needs the police", () => {
    expect(cardsOf("ABCDEF", null, true)).toEqual([...JOB_IDS]);
    expect(cardsOf("ABCDEF", null, false)).toEqual(JOB_IDS.filter((id) => id !== "reality-check"));
  });
});

describe("which can still begin", () => {
  const [one, two, three] = KNOWN as [JobId, JobId, JobId];
  test("with days: two of them, and none twice", () => {
    const done = (...all: JobId[]) => ({ done: all, rests: three });
    expect(shutOf(one, done(), true)).toBeNull();
    expect(shutOf(one, done(one), true)).toBe("done");
    expect(shutOf(two, done(one), true)).toBeNull();
    expect(shutOf(three, done(one, two), true)).toBe("today");
    expect(shutOf(one, done(one, two), true)).toBe("today");
    // What rests is only for who roams free.
    expect(shutOf(three, done(one), true)).toBeNull();
  });
  test("without days: all but the one that rests", () => {
    const board = { done: [one, two, three], rests: two };
    expect([one, two, three].map((id) => shutOf(id, board, false))).toEqual([null, "rests", null]);
  });
  test("the people of today: whose job was done is gone, and who roams free finds all of them", () => {
    const jobs = cardsOf("ABCDEF", 3, true);
    const [a, b, c] = jobs as [JobId, JobId, JobId];
    const none = jobsOf("ABCDEF", 3, true, NO_JOBS);
    expect(none).toEqual({ jobs, open: jobs });
    expect(jobsOf("ABCDEF", 3, true, { done: [b], rests: null })).toEqual({ jobs, open: [a, c] });
    const free = jobsOf("ABCDEF", null, false, { done: [one], rests: one });
    expect(free.jobs).toEqual(cardsOf("ABCDEF", null, false));
    expect(free.open).toEqual(free.jobs);
  });
});

test("what the screen says at a step, also to who is alone, and for a step without words", () => {
  const { says, name } = JOBS["reality-check"];
  const steps = Object.keys(says) as JobStep[];
  const { alone = {} } = DEFS["reality-check"];
  expect(Object.keys(alone).length).toBeGreaterThan(0);
  for (const step of steps) {
    for (const crew of [2, 3, 8]) expect(stepSays("reality-check", step, crew)).toBe(says[step]);
    expect(stepSays("reality-check", step, 1)).toBe(says[alone[step] ?? step]);
  }
  for (const [step, own] of Object.entries(alone) as [JobStep, JobStep][]) {
    expect(says[own]).not.toBe(says[step]);
  }
  expect(says.wheel).toBeUndefined();
  expect(stepSays("reality-check", "wheel", 2)).toBe(name);
});

test("how close they are to enough", () => {
  const of = (brought: number, got: number, lost: number) =>
    goalOf({ total: 12, enough: 7, brought, got, lost });
  expect([of(0, 0, 0), of(2, 4, 0), of(0, 6, 5)]).toEqual(["goes", "goes", "goes"]);
  expect([of(2, 5, 0), of(0, 7, 5), of(6, 1, 0)]).toEqual(["has", "has", "has"]);
  expect([of(7, 0, 5), of(12, 0, 0)]).toEqual(["passed", "passed"]);
  expect([of(0, 0, 6), of(6, 0, 6)]).toEqual(["fails", "fails"]);
});

test("the clocks and the numbers of all jobs", () => {
  expect({ ASKS, LASTS, ENDS, A_DAY, AGAIN_PAYS }).toEqual({
    ...{ ASKS: 40, LASTS: 840, ENDS: 9, A_DAY: 2, AGAIN_PAYS: 0.6 },
  });
  expect(ASKED).toEqual(["join", "leave", "go", "alone"]);
  expect(NO_JOBS).toEqual({ now: null, done: [], won: [], rests: null });
});
