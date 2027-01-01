// @vitest-environment jsdom
/**
 * The jobs of the group on the screen, word by word: the app, what somebody says about theirs, and the line at the top. What each job says
 * at every step of it is stored in `screen.json`. The rules behind it are in `cards.test.ts` and `rules.test.ts`, and where all this stands on
 * the screen in `room/board.test.tsx`.
 */
import { act, type ComponentType, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { hashText } from "../../map/num";
import type { Run } from "../../play/run";
import type { World } from "../../play/world";
import type { BoardNow } from "../../room/boardpart";
import type { RoomPage } from "../../room/page";
import { newRun } from "../../room/run";
import { mixer } from "../../sound/mixer";
import { toDo } from "./app-cards";
import { JobCallCard, NextPlace } from "./app-next";
import { OddJobs } from "./app-oddjobs";
import { JobLine, JobTalk } from "./hud-line";
import { NO_SIGHT } from "./rules-consts";
import { JOBS } from "./rules-list";
import pins from "./screen.json";
import {
  type JobBoard,
  type JobId,
  type JobNow,
  type JobSight,
  type JobStep,
  NO_JOBS,
} from "./types";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
/** Whether it still says what was stored under that name. */
const holds = (what: string, now: unknown) => {
  expect(Object.keys(pins)).toContain(what);
  expect(now, what).toStrictEqual((pins as Record<string, unknown>)[what]);
};
const KNOWN = [
  ...["slow-money", "snow-day", "reality-check", "compact-cars", "ship-happens", "swing-shift"],
] as JobId[];
const stepsOf = (id: JobId) => Object.keys(JOBS[id].says) as JobStep[];

let box: HTMLElement;
let root: Root;
const plays = vi.fn();
beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"] });
  vi.spyOn(mixer, "play").mockImplementation(plays);
  plays.mockClear();
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const draws = (what: ReactElement) => act(() => root.render(what));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** The text of all that fits, in its order. */
const texts = (where: string, of: Element = box) =>
  [...of.querySelectorAll(where)].map((el) => el.textContent);
const click = (says: string) => {
  const all = [...box.querySelectorAll("button")].filter((b) => b.textContent === says);
  expect(all, says).toHaveLength(1);
  act(() => all[0]?.click());
};
/** What a picture looks like, as one number. */
const drawn = (svg: Element | null | undefined) => hashText(svg?.innerHTML ?? "");

const name = (id: string) => (id === "me" ? "You" : id.toUpperCase());
const nowOf = (more: Partial<JobNow> = {}): JobNow => ({
  ...{ id: "snow-day", crew: ["me", "bo"], phase: "on", until: 160, step: "load" },
  ...{ total: 14, enough: 8, brought: 0, lost: 0, got: 0, safe: 2480, pay: 4340, each: 0 },
  ...more,
});
const sightOf = (more: Partial<JobSight> = {}): JobSight => ({ ...NO_SIGHT, marks: [], ...more });
const boardOf = (more: Partial<JobBoard> = {}): JobBoard => ({ ...NO_JOBS, ...more });
const runOf = (more: Partial<Run> = {}): Run => ({
  ...newRun({ difficulty: "normal", growth: "step", minutes: 10 }, 0, 2),
  ...{ phase: "day", quota: 10_000 },
  ...more,
});
const PENNY = { id: "slow-money", name: "Penny Loafer", where: "by a bank", x: 310, y: 420 };
const pageOf = (job: JobSight | null = null) => {
  const world = { job, hero: { x: 10, y: 20 }, givers: [PENNY], mark: vi.fn() };
  return { now: 100, world } as unknown as RoomPage;
};

const wants = vi.fn();
const lead = vi.fn();
beforeEach(() => {
  wants.mockClear();
  lead.mockClear();
});
type Deck = Parameters<typeof JobTalk>[0];
const deckOf = (more: Partial<Deck> = {}) => ({
  ...{ jobs: NO_JOBS, cards: ["slow-money"] as JobId[], run: null, me: "me" },
  ...{ here: ["me", "bo"], name, wants },
  ...more,
});
const NO_CALL = { goes: false, rings: false, read: () => {} };
/** The app on the phone. */
const app = (more: Partial<Deck> = {}, page: RoomPage | null = pageOf(), call = NO_CALL) =>
  draws(<OddJobs {...deckOf(more)} {...{ page, lead, call }} />);
const close = vi.fn();
/** With somebody who has a job, or at the table. */
const talk = (more: Partial<Deck> = {}) =>
  draws(<JobTalk {...{ at: "slow-money", tomorrow: null, close }} {...deckOf(more)} />);
/** The line at the top of the screen. */
const line = (
  now: JobNow | null,
  { job = null as JobSight | null, me = "me" as string | null, here = 2, page = pageOf(job) } = {},
) => draws(<JobLine {...{ jobs: boardOf({ now }), page, me, here, name, wants }} />);

describe.each(KNOWN)("%s", (id) => {
  test("its picture, its card and who has it", () => {
    app({ cards: [id] });
    const card = [drawn(box.querySelector("header svg")), ...texts("h3, article > p, dt, dd")];
    talk({ at: id, cards: [id] });
    holds(`${id}: card`, [...card, ...texts("h2, header > p")]);
  });
  test("what it says at every step, at the top of the screen and in the app", () => {
    const crews = [["me"], ["me", "bo"], ["bo", "me"], ["bo", "cy", "di", "me"]];
    const all = stepsOf(id).map((step) => {
      const lines = crews.map((crew) => {
        line(nowOf({ id, crew, step }));
        return texts("strong")[0];
      });
      return `${step}: ${[...new Set(lines)].join(" | ")}`;
    });
    holds(`${id}: lines`, all);
    // In the app all of them stand below each other, and the one that they are at says what they themselves do.
    const lists = stepsOf(id).map((step) => {
      app({ cards: [id], jobs: boardOf({ now: nowOf({ id, step }) }) });
      return texts("li").join(" / ");
    });
    holds(`${id}: list`, lists.at(-1));
    expect(new Set(lists).size).toBeGreaterThan(1);
  });
});

describe("what to do now", () => {
  const says = (job: JobSight | null, more: Partial<JobNow> = {}) => {
    line(nowOf(more), { job });
    return texts("strong")[0];
  };
  test("their own step goes before that of the rest", () => {
    expect(says(sightOf())).toBe("Load the van. More pays more");
    expect(says(null)).toBe("Load the van. More pays more");
    expect(says(sightOf({ step: "bring" }))).toBe("Bring it to the launderette");
    // The card has nothing to say about it: then its name.
    expect(says(sightOf({ step: "find" }))).toBe("Snow Day");
  });
  test("what they carry goes before that", () => {
    expect(says(sightOf({ carries: true, step: "bring" }))).toBe("Carry it to a car");
    expect(says(sightOf({ carries: true, can: "load", into: "Merrow" }))).toBe(
      "Put it in the Merrow",
    );
    expect(says(sightOf({ carries: true, can: "load" }))).toBe("Put it in the car");
  });
  test("and what they hear goes before everything", () => {
    // Only among the containers there is something to knock on.
    const heard = Array.from({ length: 10 }, (_, said) =>
      says(sightOf({ said, carries: true, step: "lift" }), { id: "swing-shift", step: "seek" }),
    );
    expect(heard).toEqual([
      ...["Shoes! This is the one", "No. Bananas", "No. Office chairs", "No. Nothing. It echoes"],
      ...["No. Somebody snores in there", "No. Garden gnomes", "No. Left-handed umbrellas"],
      ...["No. A smaller container", "No. Rubber ducks", "No. Bananas"],
    ]);
  });
  test("it is there at once, also when nobody hears of anything", () => {
    const job = sightOf();
    line(nowOf({ id: "swing-shift", step: "seek" }), { job });
    job.said = 0;
    wait(149);
    expect(texts("strong")).toEqual(["Find the container, and knock on it"]);
    wait(1);
    expect(texts("strong")).toEqual(["Shoes! This is the one"]);
  });
  test("for the phone: the name of the job and the same words, only for who is in one that goes on", () => {
    const of = (more: Partial<JobNow>, me: string | null = "me", job: JobSight | null = null) =>
      toDo(boardOf({ now: nowOf(more) }), job, me, name);
    expect(of({})).toEqual({ title: "Snow Day", says: "Load the van. More pays more" });
    expect(of({}, "me", sightOf({ carries: true }))?.says).toBe("Carry it to a car");
    expect([of({ phase: "asks" }), of({ phase: "over" }), of({}, "cy"), of({}, null)]).toEqual([
      ...[null, null, null, null],
    ]);
    expect(toDo(NO_JOBS, null, "me", name)).toBeNull();
  });
});

describe("the clues of a container", () => {
  const clues = (crew: string[], step: JobStep, all: JobSight["clues"]) => {
    line(nowOf({ id: "swing-shift", crew, step }), { job: sightOf({ clues: all }) });
    return texts(".cod-job-clues small, .cod-job-clues li");
  };
  const FOUR = ["me", "b", "c", "d"];
  test("each of them, with a picture of its colour", () => {
    const colours = [0, 1, 2, 3, 4, 5].map((n) => {
      const [, colour, beside] = clues(FOUR, "seek", [
        ["colour", n],
        ["beside", n],
      ]);
      const paints = [...box.querySelectorAll<HTMLElement>(".cod-job-clues i")];
      return [colour, beside, ...paints.map((i) => i.style.background)];
    });
    holds("clues: colours", colours);
    expect(clues(FOUR, "seek", [["pile", 1]])[1]).toBe("It stands by itself");
    expect(clues(FOUR, "seek", [["pile", 2]])[1]).toBe("It stands on one other");
    expect(clues(FOUR, "seek", [["pile", 3]])[1]).toBe("It stands on two others");
    expect(box.querySelector(".cod-job-clues i")).toBeNull();
    const parts = [0, 1, 2, 3].map((n) => clues(FOUR, "seek", [["part", n]])[1]);
    expect(parts).toEqual(
      ["north-west", "north-east", "south-west", "south-east"].map(
        (part) => `It is in the ${part} of the yard`,
      ),
    );
    expect(box.querySelector(".cod-job-clues i")).toBeNull();
  });
  test("who else knows it, and about which one it is", () => {
    const small = (many: number, step: JobStep = "seek") =>
      clues(["me", "b", "c", "d", "e"].slice(0, many), step, [["pile", 1]])[0];
    expect([small(1), small(2), small(4), small(5)]).toEqual([
      ...["You know", "Only you know", "Only you know", "You know"],
    ]);
    expect(small(2, "lift")).toBe("Only you know of the next one");
    expect(small(5, "haul")).toBe("You know of the next one");
  });
  test("only among the containers: another job shows no clue, and nobody hears anything", () => {
    const job = sightOf({ said: 0, clues: [["pile", 1]] });
    line(nowOf(), { job });
    expect(texts("strong")).toEqual(["Load the van. More pays more"]);
    expect(box.querySelector(".cod-job-clues")).toBeNull();
    line(nowOf({ id: "swing-shift", step: "seek" }), { job });
    expect(texts("strong")).toEqual(["Shoes! This is the one"]);
    expect(texts(".cod-job-clues li")).toEqual(["It stands by itself"]);
  });
  test("without any there is nothing", () => {
    expect(clues(FOUR, "seek", [])).toEqual([]);
    line(nowOf());
    expect(box.querySelector(".cod-job-clues")).toBeNull();
  });
});

describe("the goal", () => {
  const goal = (more: Partial<JobNow>, loaded = 0) => {
    line(nowOf({ total: 6, enough: 4, ...more }), { job: sightOf({ loaded }) });
    const el = box.querySelector(".cod-job .cod-job-goal");
    const svg = el?.querySelector("svg");
    return [el?.getAttribute("data-is"), el?.textContent, svg ? drawn(svg) : null];
  };
  test("how far they are, with a tick for enough and a cross for never", () => {
    const [tick, cross] = [goal({ brought: 4 })[2], goal({ lost: 3 })[2]];
    holds("tick and cross", [tick, cross]);
    expect(goal({ brought: 1, got: 2 })).toEqual(["goes", "3 of 4 sacks to pass", null]);
    expect(goal({ brought: 2, got: 2 })).toEqual(["has", "Enough! Now to the launderette", tick]);
    expect(goal({ brought: 4 })).toEqual(["passed", "Passed! Every extra one pays more", tick]);
    expect(goal({ brought: 4, lost: 1 })[1]).toBe("Passed! Every extra one pays more");
    expect(goal({ brought: 4, lost: 2 })[1]).toBe("Passed!");
    expect(goal({ lost: 3 })).toEqual(["fails", "Too much is lost to pass", cross]);
  });
  test("with what is in this car", () => {
    expect(goal({}, 1)[1]).toBe("0 of 4 sacks to pass, 1 in this car");
    line(nowOf(), { job: null });
    expect(texts(".cod-job-goal")).toEqual(["0 of 8 sacks to pass"]);
  });
  test("a box for every piece, with a line behind the last one they need", () => {
    line(nowOf({ total: 7, enough: 4, brought: 2, got: 1, lost: 2 }));
    const boxes = [...box.querySelectorAll(".cod-job-sacks i")].map((el) =>
      ["in", "got", "lost", "enough"].filter((is) => el.hasAttribute(`data-${is}`)).join("+"),
    );
    expect(boxes).toEqual(["in", "in", "got", "enough", "", "lost", "lost"]);
  });
});

describe("the question to join", () => {
  const parts = () => {
    const el = box.querySelector("section");
    const is = ["data-kind", "data-stays", "aria-label"].map((what) => el?.getAttribute(what));
    const buttons = [...box.querySelectorAll("button")].map(
      (b) => `${b.textContent}${b.hasAttribute("data-quiet") ? " (quiet)" : ""}`,
    );
    return { is, says: texts("strong, span"), buttons };
  };
  test("who is not in it hears who asks, and can join", () => {
    line(nowOf({ phase: "asks", crew: ["bo"], until: 120.2 }));
    expect(parts()).toEqual({
      is: ["asks", "true", "Snow Day"],
      says: ["BO: who is in?", "Snow Day, 21 s"],
      buttons: ["Join"],
    });
    click("Join");
    expect(wants.mock.calls).toEqual([["snow-day", "join"]]);
  });
  test("who is in it alone can only leave", () => {
    line(nowOf({ phase: "asks", crew: ["me"], until: 90 }), { here: 3 });
    expect(parts()).toEqual({
      is: ["asks", null, "Snow Day"],
      says: ["Snow Day", "1 of 3 are in, 0 s"],
      buttons: ["Never mind (quiet)"],
    });
    click("Never mind");
    expect(wants.mock.calls).toEqual([["snow-day", "leave"]]);
  });
  test("two of them do not have to wait", () => {
    line(nowOf({ phase: "asks" }), { here: 1 });
    expect(parts().says[1]).toBe("2 of 2 are in, 60 s");
    expect(parts().buttons).toEqual(["Go", "Never mind (quiet)"]);
    click("Go");
    expect(wants.mock.calls).toEqual([["snow-day", "go"]]);
    line(nowOf({ phase: "asks", crew: ["bo", "cy"] }));
    expect(parts().buttons).toEqual(["Join"]);
  });
  test("nobody asks, or nobody looks: nothing", () => {
    line(null);
    expect(box.innerHTML).toBe("");
    line(nowOf(), { me: null });
    expect(box.innerHTML).toBe("");
    // Who does not play is not asked either.
    line(nowOf({ phase: "asks", crew: ["bo"] }), { me: null });
    expect(box.innerHTML).toBe("");
    // One that goes on is only for who is in it.
    line(nowOf({ crew: ["bo"] }));
    expect(box.innerHTML).toBe("");
  });
});

describe("passed, or not", () => {
  const verdict = () => {
    const el = box.querySelector(".cod-job-end");
    return (
      el && [
        el.getAttribute("data-won"),
        drawn(el.querySelector("svg")),
        ...texts("strong, span, p", el),
      ]
    );
  };
  const [tick, cross] = [() => drawnOf(4), () => drawnOf(0)];
  /** The sign of a goal that is reached, and of one that never can be. */
  function drawnOf(brought: number) {
    const now = nowOf({ total: 6, enough: 4, brought, lost: 6 - brought });
    line(now, { page: pageOf() });
    const sign = drawn(box.querySelector(".cod-job .cod-job-goal svg"));
    act(() => root.unmount());
    root = createRoot(box);
    return sign;
  }
  test("right when they pass, for three and a half seconds, once", () => {
    const sign = tick();
    line(nowOf({ total: 6, enough: 4, brought: 3 }));
    expect(verdict()).toBeNull();
    line(nowOf({ total: 6, enough: 4, brought: 4 }));
    expect(verdict()).toEqual([
      ...["true", sign, "Passed", "Snow Day", "Every extra one pays more."],
    ]);
    expect(plays.mock.calls).toEqual([["quota"]]);
    wait(3599);
    expect(verdict()).not.toBeNull();
    wait(1);
    expect(verdict()).toBeNull();
    line(nowOf({ total: 6, enough: 4, brought: 5 }));
    wait(200);
    expect(verdict()).toBeNull();
    expect(plays).toHaveBeenCalledTimes(1);
  });
  test("not again when that is no longer so for a moment", () => {
    for (const brought of [3, 4, 3, 4]) line(nowOf({ total: 6, enough: 4, brought }));
    expect(plays).toHaveBeenCalledTimes(1);
  });
  test("who comes in later did not just pass", () => {
    line(nowOf({ total: 6, enough: 4, brought: 4 }));
    expect(verdict()).toBeNull();
    expect(plays).not.toHaveBeenCalled();
  });
  test("over, with what it paid", () => {
    const sign = tick();
    line(nowOf({ total: 6, enough: 4, brought: 5, phase: "over", each: 1200 }));
    expect(verdict()).toEqual([
      ...["true", sign, "Passed", "Snow Day"],
      "5 of 6 sacks. You needed\u00a04.$1,200 for each of you",
    ]);
    // Only that is there then.
    expect(box.querySelector(".cod-job")).toBeNull();
    line(nowOf({ total: 6, enough: 4, brought: 5, phase: "over", each: 1, crew: ["me"] }));
    expect(verdict()?.at(-1)).toBe("5 of 6 sacks. You needed\u00a04.$1 for you");
    expect(plays).not.toHaveBeenCalled();
  });
  test("the end of it comes in again, also right after they passed", () => {
    const end = () => box.querySelector(".cod-job-end");
    line(nowOf({ total: 6, enough: 4, brought: 3 }));
    line(nowOf({ total: 6, enough: 4, brought: 4 }));
    const passed = end();
    expect(passed).not.toBeNull();
    // As long as it goes on it stays the same one.
    line(nowOf({ total: 6, enough: 4, brought: 5 }));
    expect(end()).toBe(passed);
    line(nowOf({ total: 6, enough: 4, brought: 5, phase: "over" }));
    expect(end()).not.toBeNull();
    expect(end()).not.toBe(passed);
  });
  test("over, and not enough", () => {
    const sign = cross();
    line(nowOf({ total: 6, enough: 4, brought: 3 }));
    expect(plays).not.toHaveBeenCalled();
    line(nowOf({ total: 6, enough: 4, brought: 3, phase: "over" }));
    expect(verdict()).toEqual([
      ...[null, sign, "Not passed", "Snow Day", "3 of 6 sacks. You needed\u00a04."],
    ]);
    // Nothing about money.
    expect(box.querySelector(".cod-job-end b")).toBeNull();
    expect(plays.mock.calls).toEqual([["no"]]);
  });
});

describe("the app", () => {
  const cards = () => [...box.querySelectorAll("article")];
  const pays = () => texts("dd").slice(0, 3);
  test("where a job begins, how far that is, and the way there", () => {
    app({ cards: ["slow-money", "snow-day"] });
    // 300 to the side and 400 down.
    expect(texts("article > p")).toEqual([
      JOBS["slow-money"].about,
      ...["Penny Loafer has it, by a bank, 500 m away. Or look at the table in a safehouse."],
      JOBS["snow-day"].about,
    ]);
    click("Show me the way");
    expect(lead.mock.calls).toEqual([[{ x: 310, y: 420, name: "Penny Loafer" }]]);
    // It does not begin one.
    expect(texts("button")).toEqual(["Show me the way"]);
    app({}, null);
    expect(texts("button")).toEqual([]);
  });
  test("it looks again twice a second", () => {
    const page = pageOf();
    app({}, page);
    Object.assign(page.world?.hero ?? {}, { x: 310, y: 320 });
    wait(499);
    expect(texts("article > p")[1]).toContain("500 m away");
    wait(1);
    expect(texts("article > p")[1]).toContain("100 m away");
  });
  test("where to go next, for who has to go somewhere", () => {
    const read = vi.fn();
    const goes = { goes: true, rings: true, read };
    const page = pageOf(sightOf({ marks: [["drop", 10, 220]] }));
    const jobs = boardOf({ now: nowOf() });
    app({ jobs }, page, goes);
    expect(texts(".cod-job-next small, .cod-job-next b")).toEqual([
      ...["Where to go next, 200 m", "Load the van. More pays more"],
    ]);
    click("Navigate");
    expect(lead.mock.calls).toEqual([[{ name: "Snow Day", x: 10, y: 220, job: "drop" }]]);
    click("Set a waypoint");
    expect(texts(".cod-job-next button")[0]).toBe("It is on your map");
    // Another thing to do has a button of its own.
    app({ jobs: boardOf({ now: nowOf({ step: "bring" }) }) }, page, goes);
    expect(texts(".cod-job-next button")[0]).toBe("Set a waypoint");
    app({ jobs }, page, { ...goes, goes: false });
    expect(box.querySelector(".cod-job-next")).toBeNull();
    app({}, page, goes);
    expect(box.querySelector(".cod-job-next")).toBeNull();
    app({ jobs }, null, goes);
    expect(box.querySelector(".cod-job-next")).toBeNull();
  });
  test("how far that is, it says again two and a half times a second", () => {
    const page = pageOf(sightOf({ marks: [["drop", 10, 220]] }));
    const jobs = boardOf({ now: nowOf() });
    // By itself: the app around it looks again at another pace, and would draw it along.
    const { title, says } = toDo(jobs, null, "me", name) ?? { title: "", says: "" };
    const world = page.world as World;
    const far = () => texts("small")[0];
    for (const [Part, before] of [
      [NextPlace, "Where to go next, "],
      [JobCallCard, ""],
    ] as const) {
      Object.assign(world.hero, { x: 10, y: 20 });
      draws(<Part {...{ world, title, says, lead }} read={() => {}} />);
      expect(far()).toBe(`${before}200 m`);
      Object.assign(world.hero, { x: 10, y: 120 });
      wait(399);
      expect(far()).toBe(`${before}200 m`);
      wait(1);
      expect(far()).toBe(`${before}100 m`);
    }
  });
  test("what it pays follows from the quota, how many are here, better contacts and the job before", () => {
    const all = ["4 of 7 sacks to the chop shop", "$1,600", "$2,800"];
    app();
    expect([pays(), texts("dt")[2]]).toEqual([all, "All 7 pay"]);
    // Alone it says what there is for two.
    app({ here: ["me"] });
    expect(pays()).toEqual(all);
    app({ here: ["me", "b", "c", "d"] });
    expect(pays()).toEqual(["6 of 9 sacks to the chop shop", "$2,640", "$3,960"]);
    app({ run: runOf() });
    expect(pays()[2]).toBe("$4,480");
    app({ run: runOf({ ups: { cars: 0, jobs: 3, damage: 0 } }) });
    expect(pays()[2]).toBe("$5,880");
    app({ run: runOf(), jobs: boardOf({ done: ["snow-day"] }) });
    expect(pays()[2]).toBe("$2,730");
    app({ jobs: boardOf({ done: ["snow-day"] }) });
    expect(pays()).toEqual(all);
  });
  test("the one that goes on comes first, with who is in it and what it really pays", () => {
    const now = nowOf({ step: "gate" });
    app({ cards: ["slow-money", "snow-day", "swing-shift"], jobs: boardOf({ now }) });
    expect(texts("h3")).toEqual(["Snow Day", "Slow Money", "Swing Shift"]);
    expect(cards().map((el) => el.getAttribute("data-on"))).toEqual(["true", null, null]);
    expect(pays()).toEqual(["8 of 14 sacks to the launderette", "$2,480", "$4,340"]);
    expect(texts("article:first-child > p").at(-1)).toBe("In it: You, BO");
    const steps = [...box.querySelectorAll("li")].map((li) => {
      const svg = li.querySelector("svg");
      const sign = svg?.querySelector("circle")?.getAttribute("r") ?? "tick";
      return [li.getAttribute("data-is"), li.getAttribute("aria-current"), sign, li.textContent];
    });
    expect(steps).toEqual([
      ["done", null, "tick", "Done: Get the pink van of the bakery"],
      ["done", null, "tick", "Done: Drive it to the warehouse"],
      ["now", "step", "6", "Get in, and open the big door"],
      ["next", null, "9", "Load the van. More pays more"],
      ["next", null, "9", "Bring it to the launderette"],
    ]);
    expect(texts(".cod-job-goal")).toEqual(["0 of 8 sacks to pass"]);
    // No way to the others: one at a time.
    app({ cards: ["slow-money", "snow-day"], jobs: boardOf({ now }) });
    expect(texts("article:last-child button")).toEqual(["Show me the way"]);
  });
  test("their own step is the one they see", () => {
    const now = nowOf({ id: "reality-check", step: "film" });
    app({ cards: ["reality-check"], jobs: boardOf({ now }) }, pageOf(sightOf({ step: "act" })));
    expect(texts("li")).toEqual([
      ...["Done: Get the blue camera van", "You are the star. Make trouble"],
      "Bring the tape to the video shop",
    ]);
  });
  test("who is not in it does not see its steps, and can join", () => {
    for (const me of ["cy", null]) {
      // From the moment it began it counts as one of today.
      const jobs = boardOf({ now: nowOf(), done: ["snow-day"] });
      app({ cards: ["snow-day"], jobs, run: runOf(), me });
      expect(texts("li, .cod-job-goal")).toEqual([]);
      expect(texts("button, .cod-app-note")).toEqual([
        ...["Join", "Everybody who is in it gets the same."],
      ]);
    }
    // Nobody has to go to who had it.
    app({ jobs: boardOf({ now: nowOf({ id: "slow-money" }) }) });
    expect(texts("button")).toEqual(["Leave the job"]);
    app({ cards: ["snow-day"], jobs: boardOf({ now: nowOf({ phase: "asks" }) }) });
    expect(texts("li, .cod-job-goal")).toEqual([]);
  });
  test("a job that they passed keeps its tick", () => {
    const jobs = boardOf({ done: ["slow-money"], won: ["slow-money"] });
    app({ jobs, run: runOf() });
    expect(texts(".cod-job-goal")).toEqual(["Passed today"]);
    expect(box.querySelector(".cod-job-goal")?.getAttribute("data-is")).toBe("passed");
    app({ jobs });
    expect(texts(".cod-job-goal")).toEqual(["Passed"]);
    // Again: how it goes now counts.
    app({ jobs: { ...jobs, now: nowOf({ id: "slow-money", phase: "asks" }) } });
    expect(texts(".cod-job-goal")).toEqual([]);
    app({ jobs: boardOf({ done: ["slow-money"] }), run: runOf() });
    expect(texts(".cod-job-goal")).toEqual([]);
  });
  test("why one cannot begin now", () => {
    const notes = (jobs: Partial<JobBoard>, run: Run | null) => {
      app({ jobs: boardOf(jobs), run });
      return [...texts(".cod-app-note"), ...texts("button")];
    };
    expect(notes({ done: ["slow-money"] }, runOf())).toEqual([
      "You did this one today. Come back tomorrow.",
    ]);
    expect(notes({ done: ["snow-day", "swing-shift"] }, runOf())).toEqual([
      "2 a day is all there is. Come back tomorrow.",
    ]);
    expect(notes({ rests: "slow-money" }, null)).toEqual(["It is back in a minute or two."]);
    expect(notes({}, null)).toEqual(["Show me the way"]);
  });
});

describe("where a job begins", () => {
  const note = () => texts(".cod-app-note");
  const main = () =>
    [...box.querySelectorAll<HTMLButtonElement>("article button")].map(
      (b) => `${b.textContent}${b.disabled ? " (off)" : ""}${b.dataset.quiet ? " (quiet)" : ""}`,
    );
  test("who it is, what they say, and a button to ask the others", () => {
    talk();
    const [section] = box.children;
    expect([section?.getAttribute("aria-label"), document.activeElement === section]).toEqual([
      ...["Penny Loafer", true],
    ]);
    // Only this gives it the focus, and never the tab key.
    expect(section?.getAttribute("tabindex")).toBe("-1");
    expect(texts("h2, header > p")).toEqual([
      ...["Penny Loafer", "“That van does thirty. My grandmother does forty.”"],
    ]);
    expect([main(), note()]).toEqual([
      ["Ask who is in"],
      ["Everybody who is in it gets the same."],
    ]);
    click("Ask who is in");
    expect(wants.mock.calls).toEqual([["slow-money", "join"]]);
  });
  test("alone nobody can", () => {
    talk({ here: ["me"] });
    expect([main(), note()]).toEqual([
      ["Ask who is in (off)"],
      ["Bring a friend. A job is for two or more."],
    ]);
  });
  test("not while another one goes on, but right after it", () => {
    talk({ jobs: boardOf({ now: nowOf() }) });
    expect([main(), note()]).toEqual([["Ask who is in (off)"], ["One job at a time."]]);
    talk({ jobs: boardOf({ now: nowOf({ phase: "over" }) }) });
    expect(main()).toEqual(["Ask who is in"]);
    talk({ jobs: boardOf({ rests: "slow-money" }) });
    expect([main(), note()]).toEqual([["Ask who is in (off)"], ["It is back in a minute or two."]]);
  });
  test("while it waits for the others", () => {
    const asks = (more: Partial<JobNow>, here = ["me", "bo", "cy"]) =>
      talk({ here, jobs: boardOf({ now: nowOf({ id: "slow-money", phase: "asks", ...more }) }) });
    asks({ crew: ["me"] });
    expect([main(), note()]).toEqual([
      ["Leave the job (quiet)"],
      ["It begins when everybody is in, or when one of you says go."],
    ]);
    expect(texts("article > p")[1]).toBe("In it: You (1 of 3)");
    asks({ crew: ["me", "bo"] }, ["me"]);
    expect(main()).toEqual(["Go", "Leave the job (quiet)"]);
    expect(texts("article > p")[1]).toBe("In it: You, BO (2 of 2)");
    click("Go");
    click("Leave the job");
    asks({ crew: ["bo", "cy"] });
    expect([main(), note()]).toEqual([["Join"], ["Everybody who is in it gets the same."]]);
    click("Join");
    expect(wants.mock.calls.map(([, what]) => what)).toEqual(["go", "leave", "join"]);
  });
  test("and while it goes on", () => {
    talk({ jobs: boardOf({ now: nowOf({ id: "slow-money" }) }) });
    expect([main(), note()]).toEqual([["Leave the job (quiet)"], []]);
    expect(texts("article > p").at(-1)).toBe("In it: You, BO");
  });
  test("at the table: all of them by day, and at night those of tomorrow", () => {
    const table = (tomorrow: boolean | null) => {
      talk({ at: "board", tomorrow, cards: ["slow-money", "snow-day"] });
      const label = box.children[0]?.getAttribute("aria-label");
      return [label, ...texts("h2, section header > p, h3"), main().length];
    };
    expect(table(null)).toEqual([
      ...["Jobs", "Jobs", "Pick one. Then everybody hears of it.", "Slow Money", "Snow Day", 2],
    ]);
    expect(table(true)).toEqual([
      ...["Jobs", "Jobs", "These are for tomorrow. Get some sleep.", "Slow Money", "Snow Day", 0],
    ]);
    const other = "Tomorrow you wake up in another city. Nobody knows what there is to do.";
    expect(table(false)).toEqual(["Jobs", "Jobs", other, 0]);
  });
  test("away with Back or Escape, and with no other key", () => {
    close.mockClear();
    talk();
    click("Back");
    expect(close).toHaveBeenCalledTimes(1);
    const press = (code: string) =>
      act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { code })));
    press("KeyE");
    expect(close).toHaveBeenCalledTimes(1);
    press("Escape");
    expect(close).toHaveBeenCalledTimes(2);
    draws(<p />);
    press("Escape");
    expect(close).toHaveBeenCalledTimes(2);
  });
  test("alone only in a test version", async () => {
    // It is decided when its file loads, so here all of it loads once more, as in a test version.
    vi.stubEnv("NEXT_PUBLIC_TEST_TOOLS", "1");
    vi.resetModules();
    const { talk: own } = await import("./hud");
    vi.unstubAllEnvs();
    // As the board has it: it knows the job that they stand at, and works out the rest.
    const Show = own.Show as ComponentType<BoardNow>;
    const shows = ({ here = ["me", "bo"], jobs = NO_JOBS }: Partial<Deck>) => {
      const now = {
        ...{ head: { run: null, jobs, code: "ABCDEF", police: "normal" }, world: {}, me: "me" },
        ...{ name, wants, here: here.map((id) => ({ id, name: id })), stopsAsking: close },
        over: { asking: "slow-money", picks: false, asleep: false, reading: false },
      };
      draws(<Show {...(now as unknown as BoardNow)} />);
      return main();
    };
    expect(shows({ here: ["me"] })).toEqual(["Ask who is in (off)", "Alone, as a test (quiet)"]);
    click("Alone, as a test");
    expect(wants.mock.calls).toEqual([["slow-money", "alone"]]);
    expect(shows({ jobs: boardOf({ now: nowOf() }) })).toEqual(["Ask who is in (off)"]);
    expect(shows({ jobs: boardOf({ now: nowOf({ id: "slow-money" }) }) })).toEqual([
      "Leave the job (quiet)",
    ]);
  });
});
