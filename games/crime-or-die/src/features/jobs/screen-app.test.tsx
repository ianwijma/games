// @vitest-environment jsdom
/** The app of the jobs of the group, and the place where a job begins, word by word. See `screen.test.tsx`. */
import { act, type ComponentType, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Run } from "../../play/run";
import type { World } from "../../play/world";
import type { BoardNow } from "../../room/boardpart";
import type { RoomPage } from "../../room/page";
import { newRun } from "../../room/run";
import { mixer } from "../../sound/mixer";
import { toDo } from "./app-cards";
import { JobCallCard, NextPlace } from "./app-next";
import { OddJobs } from "./app-oddjobs";
import { JobTalk } from "./hud-line";
import { JOBS } from "./rules-list";
import { type JobBoard, type JobNow, NO_JOBS } from "./types";
import { wait, name, nowOf, sightOf, boardOf, pageOf, type Deck, NO_CALL, deck } from "./testdeck";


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
const runOf = (more: Partial<Run> = {}): Run => ({
  ...newRun({ difficulty: "normal", growth: "step", minutes: 10 }, 0, 2),
  ...{ phase: "day", quota: 10_000 },
  ...more,
});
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
