// @vitest-environment jsdom
/**
 * The jobs of the group on the screen, word by word: what somebody says about theirs, the line at the top, and how it went. What each job
 * says at every step of it is stored in `screen.json`. The app, and where a job begins: `screen-app.test.tsx`. The rules behind it are in
 * `cards.test.ts` and `rules.test.ts`, and where all this stands on the screen in `room/board.test.tsx`.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { hashText } from "../../map/num";
import type { RoomPage } from "../../room/page";
import { mixer } from "../../sound/mixer";
import { toDo } from "./app-cards";
import { OddJobs } from "./app-oddjobs";
import { JobLine, JobTalk } from "./hud-line";
import { JOBS } from "./rules-list";
import pins from "./screen.json";
import { boardOf, type Deck, deck, NO_CALL, name, nowOf, pageOf, sightOf, wait } from "./testdeck";
import { type JobId, type JobNow, type JobSight, type JobStep, NO_JOBS } from "./types";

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

const { plays, wants, lead, deckOf, close } = deck();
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
beforeEach(() => {
  wants.mockClear();
  lead.mockClear();
});
/** The app on the phone. */
const app = (more: Partial<Deck> = {}, page: RoomPage | null = pageOf(), call = NO_CALL) =>
  draws(<OddJobs {...deckOf(more)} {...{ page, lead, call }} />);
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
