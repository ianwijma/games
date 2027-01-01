// @vitest-environment jsdom
/**
 * How a day went, word by word: the report by day and at night, the end of a run, the line at the top of the screen at night, and what keeps
 * the game. A code for the whole HTML of each state is stored in `hud-night.json`.
 */
import * as shell from "@games/react";
import { act } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PATIENCE, type Report } from "../../play/run";
import type { RoomPage } from "../../room/page";
import { KeepsDay, Night, NightLine } from "./hud-night";
import pins from "./hud-night.json";
import { colour, onScreen, people, rowOf, runOf } from "./testscreen";

const screen = onScreen();
const { draws, wait, texts, button, press } = screen;
/** Whether all of it still looks as it did. */
const holds = (what: string) => {
  expect(Object.keys(pins)).toContain(what);
  expect(screen.code(), what).toBe((pins as Record<string, number>)[what]);
};

/** Of the page of a player only how late it is there. */
const page = { now: 0 } as RoomPage & { now: number };
const [say, go, again] = [vi.fn(), vi.fn(), vi.fn()];
beforeEach(() => {
  Object.assign(page, { now: 2000 });
  for (const one of [say, go, again]) one.mockClear();
});

/** Bo earned most, and stands second in the list of the day. */
const ROWS = [
  rowOf("ann", { earned: 1500, haul: 900, banked: 900, lost: 600, crashes: 3, hits: 1 }),
  rowOf("bo", { earned: 6000, haul: 4200, banked: 6300, jump: 21, combo: 175, downs: 2 }),
  rowOf("cy", { earned: 300, arrests: 1 }),
];
const REPORT: Report = {
  ...{ day: 2, quota: 7500, banked: 8100, rows: ROWS },
  ...{ line: [0, 900, 900, 5100, 8100], heats: [0, 2, 0, 5] },
};
type NightProps = Parameters<typeof Night>[0];
const nightOf = (more: Parameters<typeof runOf>[0] = {}) =>
  runOf({ phase: "night", since: 1900, until: 0, report: REPORT, wallet: 4100, ...more });
const shows = (more: Partial<NightProps> = {}) => {
  const own = { run: nightOf(), random: false, making: null, page, me: "ann", isOwner: true };
  draws(<Night {...{ ...own, here: people("ann", "bo"), colour, say, go, again }} {...more} />);
};
const note = () => texts(".cod-night > footer p")[0];

describe("the report of a day", () => {
  test("what is in the bank, who earned what, and who did best and worst", () => {
    shows();
    expect(texts("h2, h3")).toEqual([
      ...["Day 2 done", "In the bank", "Over the day", "Earned", "Best", "Worst"],
    ]);
    expect(texts("section:first-of-type > :not(h3)")).toEqual([
      ...["$8,100", "Quota $7,500", "Made it", "The team has $4,100"],
    ]);
    // Whoever earned most stands first, whatever the order of the day is.
    expect(texts(".cod-night-rows li")).toEqual(["Bo$6,000", "Ann$1,500", "Cy$300"]);
    expect(texts(".cod-night-awards li")).toEqual([
      ...["Biggest haulBo $4,200", "Earned mostBo $6,000", "Best comboBo ×1.75"],
      ...["Longest jumpBo 2.1 s", "Ran most errandsAnn 1 job"],
      ...["Most money lostAnn $600", "Worst driverAnn 3 crashes", "On the groundBo 2 times"],
      "Friend of the policeCy 1 arrest",
    ]);
    expect(screen.box.querySelector("[role=dialog]")?.getAttribute("aria-label")).toBe(
      "Day 2 is done",
    );
    holds("a day");
    expect(ROWS.map((r) => r.id)).toEqual(["ann", "bo", "cy"]);
  });

  test("the one of the next day is about that day alone", () => {
    shows();
    const rows = [rowOf("bo", { earned: 40 }), rowOf("ann", { earned: 80 })];
    const report = { day: 3, quota: 10_000, banked: 9999, line: [0, 9999], heats: [], rows };
    // What the run has by then is of the day after it, and that is not in here.
    shows({ run: nightOf({ day: 4, banked: 20_000, report, wallet: 7 }) });
    expect(texts("h2, section:first-of-type > :not(h3)")).toEqual([
      ...["Day 3 done", "$9,999", "Quota $10,000", "Missed", "The team has $7"],
    ]);
    expect(texts(".cod-night-rows li")).toEqual(["Ann$80", "Bo$40"]);
    expect(texts(".cod-night-awards li")).toEqual(["Earned mostAnn $80"]);
    expect(texts("h3")).not.toContain("Worst");
    expect(texts(".cod-night-heat")).toEqual([]);
    holds("another day");
  });

  test("nobody earned a thing", () => {
    const rows = [rowOf("ann"), rowOf("bo")];
    shows({ run: nightOf({ report: { ...REPORT, rows } }) });
    expect(texts("h3")).toEqual(["In the bank", "Over the day", "Earned"]);
    expect(texts(".cod-night-rows li")).toEqual(["Ann$0", "Bo$0"]);
    holds("nobody earned a thing");
    // Only what they lost: then there is a worst, and no best.
    shows({ run: nightOf({ report: { ...REPORT, rows: [rowOf("ann", { lost: 5 })] } }) });
    expect(texts("h3").slice(3)).toEqual(["Worst"]);
  });

  test("the bar of somebody is as long as their part of who earned most, also of a dollar", () => {
    const parts = (...earned: number[]) => {
      const rows = earned.map((much, n) => rowOf(`p${n}`, { earned: much }));
      shows({ run: nightOf({ report: { ...REPORT, rows } }) });
      const all = screen.box.querySelectorAll<HTMLElement>(".cod-night-rows li");
      return [...all].map((el) => el.style.getPropertyValue("--part"));
    };
    expect(parts(100, 400, 0)).toEqual(["1", "0.25", "0"]);
    expect(parts(1, 0)).toEqual(["1", "0"]);
    expect(parts(0, 0)).toEqual(["0", "0"]);
  });

  test("without one there is nothing to see", () => {
    shows({ run: nightOf({ report: null }) });
    expect(screen.box.innerHTML).toBe("");
  });
});

describe("the line of what was in the bank", () => {
  const drawn = (line: number[], quota: number, heats: number[] = []) => {
    shows({ run: nightOf({ report: { ...REPORT, line, quota, heats } }) });
    const d = (name: string) =>
      screen.box.querySelector(`.cod-night-line path.${name}`)?.getAttribute("d");
    return [d("line"), d("quota"), d("fill")];
  };
  test("goes over the whole width, as high as the most of it, with the quota", () => {
    // A bit of room above the highest of the two: 100 of 108.
    expect(drawn([0, 50, 100], 50)).toEqual([
      "M0.0 100.0L120.0 53.7L240.0 7.4",
      "M0 53.7037037037037H240",
      "M0.0 100.0L120.0 53.7L240.0 7.4L240 100L0 100z",
    ]);
    expect(drawn([0, 25], 100).slice(0, 2)).toEqual([
      ...["M0.0 100.0L240.0 76.9", "M0 7.407407407407405H240"],
    ]);
  });
  test("a day that was over at once began with nothing", () => {
    expect(drawn([100], 100)[0]).toBe("M0.0 100.0L240.0 7.4");
    expect(drawn([], 100)[0]).toBe("M0.0 100.0");
    expect(drawn([0, 0], 0)).toEqual(["M0.0 100.0L240.0 100.0", "M0 100H240", expect.anything()]);
  });
  test("below it the police lights, when there were any", () => {
    drawn([0, 1], 1, [0, 0, 0]);
    expect(screen.box.querySelector(".cod-night-heat")).toBeNull();
    // One light for half a minute is enough.
    drawn([0, 1], 1, [0, 1]);
    expect(screen.box.querySelector(".cod-night-heat")).not.toBeNull();
    drawn([0, 1], 1, [0, 2, 1]);
    const heat = screen.box.querySelector(".cod-night-heat svg");
    expect(heat?.getAttribute("viewBox")).toBe("0 0 3 6");
    expect(heat?.querySelector("path")?.getAttribute("d")).toBe(
      "M0 6v0h1v0zM1 6v-2h1v2zM2 6v-1h1v1z",
    );
  });
});

describe("they read it by day", () => {
  const presses = (code: string) => {
    const e = new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true });
    act(() => void document.body.dispatchEvent(e));
    return e.defaultPrevented;
  };
  test("and go back with the button, with Escape, or with the key that opened it", () => {
    const [close, city] = [vi.fn(), vi.fn()];
    document.body.addEventListener("keydown", city);
    shows({ close });
    expect(texts("footer button")).toEqual(["Back"]);
    holds("read by day");
    press("Back");
    expect(close).toHaveBeenCalledTimes(1);
    for (const code of ["Escape", "KeyE", "Enter"]) expect(presses(code), code).toBe(true);
    expect(close).toHaveBeenCalledTimes(4);
    // The city does not hear those, or they would do something there as well. All others it does.
    expect(city).not.toHaveBeenCalled();
    expect(presses("KeyW")).toBe(false);
    expect([close.mock.calls.length, city.mock.calls.length]).toEqual([4, 1]);
    document.body.removeEventListener("keydown", city);
  });
  test("with another way back only that one, and none after it is gone", () => {
    const [first, second] = [vi.fn(), vi.fn()];
    shows({ close: first });
    shows({ close: second });
    presses("Escape");
    expect([first, second].map((f) => f.mock.calls.length)).toEqual([0, 1]);
    screen.gone();
    expect(presses("Escape")).toBe(false);
    expect(second).toHaveBeenCalledTimes(1);
    // At night there is no way back.
    shows();
    expect(presses("Escape")).toBe(false);
  });
});

describe("they read it at night, in a city without a safehouse", () => {
  const REPAIRED = "The city is repaired overnight. What you broke is whole again.";
  const ELSEWHERE = "Tomorrow you wake up in another city.";

  test("who plays alone waits for nobody", () => {
    shows({ here: people("ann") });
    expect(note()).toBe(REPAIRED);
    holds("alone at night");
    shows({ here: people("ann"), random: true });
    expect(note()).toBe(ELSEWHERE);
  });

  test("it says for whom they wait, and never for who reads it", () => {
    const here = people("ann", "bo", "cy");
    shows({ here });
    expect(note()).toBe("Waiting for Bo, Cy");
    shows({ here, run: nightOf({ yes: ["bo"] }) });
    expect(note()).toBe("Waiting for Cy");
    // Only the one who reads it is left, and then nobody.
    shows({ here, run: nightOf({ yes: ["bo", "cy"] }) });
    expect(note()).toBe(REPAIRED);
    shows({ here, run: nightOf({ yes: ["cy", "ann", "bo"] }), random: true });
    expect(note()).toBe(ELSEWHERE);
    shows({ here, run: nightOf({ yes: ["ann", "bo"] }), me: "bo" });
    expect(note()).toBe("Waiting for Cy");
  });

  test("they say that they are ready, and take it back", () => {
    shows();
    expect(button("Ready for day 3").getAttribute("aria-pressed")).toBe("false");
    press("Ready for day 3");
    expect(say.mock.calls).toEqual([[true]]);
    // That of somebody else is not theirs.
    shows({ run: nightOf({ yes: ["bo"] }) });
    button("Ready for day 3");
    shows({ run: nightOf({ yes: ["bo", "ann"] }) });
    expect(button("Not ready").getAttribute("aria-pressed")).toBe("true");
    press("Not ready");
    expect(say.mock.calls).toEqual([[true], [false]]);
    // Who only looks is nobody.
    shows({ me: null, run: nightOf({ yes: ["bo", "ann"] }) });
    button("Ready for day 3");
  });

  test("the city of tomorrow has to be there first", () => {
    shows({ random: true, making: 0.404 });
    expect(button("Making the city… 40%").disabled).toBe(true);
    shows({ random: true, making: 0 });
    expect(button("Making the city… 0%").disabled).toBe(true);
    shows({ random: true });
    expect(button("Ready for day 3").disabled).toBe(false);
  });

  test("once the owner is ready they go on without the others, after a minute", () => {
    const run = nightOf({ since: 2000, yes: ["ann"] });
    const force = () => button("Begin without them");
    shows({ run });
    expect(force().hidden).toBe(true);
    page.now = 2000 + PATIENCE - 0.1;
    wait(500);
    expect(force().hidden).toBe(true);
    page.now = 2000 + PATIENCE;
    wait(499);
    expect(force().hidden).toBe(true);
    wait(1);
    expect(force().hidden).toBe(false);
    press("Begin without them");
    expect([go.mock.calls.length, say.mock.calls.length]).toEqual([1, 0]);
    holds("the owner can go on");
    // The second night begins with a minute of its own.
    shows({ run: nightOf({ day: 3, since: 2050, yes: ["ann"] }) });
    wait(500);
    expect(force().hidden).toBe(true);
  });

  test("who is not ready themselves cannot, nor a guest, nor when nobody is left to wait for", () => {
    page.now = 9000;
    const words = () => texts("footer button");
    for (const more of [
      { run: nightOf({ yes: ["bo"] }) },
      { run: nightOf({ yes: ["ann"] }), isOwner: false },
      { run: nightOf({ yes: ["ann", "bo"] }) },
    ]) {
      shows(more);
      wait(500);
      expect(words()).toHaveLength(1);
    }
    shows({ run: nightOf({ yes: ["ann"] }) });
    expect(words()).toEqual(["Begin without them", "Not ready"]);
  });

  test("the chat stands beside it", () => {
    shows({ chat: <em>All that was said</em> });
    expect(texts("h3").slice(-1)).toEqual(["Chat"]);
    expect(texts(".cod-night-chat")).toEqual(["All that was said"]);
    holds("with the chat");
  });
});

describe("the end of the run", () => {
  const SUMS = [
    rowOf("bo", { earned: 9000, haul: 4200, crashes: 9 }),
    rowOf("ann", { earned: 9000, haul: 100, crashes: 1, hits: 4 }),
  ];
  const over = (more: Partial<NightProps> = {}) => {
    const money = { banked: 2100, quota: 9000, total: 14_300, sums: SUMS };
    const run = nightOf({ phase: "over", day: 3, ...money, report: { ...REPORT, day: 3 } });
    shows({ run, ...more });
  };
  test("how many days they made, what was in the bank, and something of everybody", () => {
    over();
    expect(texts("h2, header p, h3")).toEqual([
      ...["Lights out", "Quota missed on day 3: $2,100 of $9,000", "Days survived", "Highlights"],
    ]);
    expect(texts("section:first-of-type > :not(h3)")).toEqual([
      ...["2", "In the bank, all together", "$14,300"],
    ]);
    expect(texts(".cod-night-rows li")).toEqual([
      ...["BoBiggest haul $4,200", "AnnRan most errands 4 jobs"],
    ]);
    holds("it is over");
  });
  test("only the owner begins another one, and there is no way back or on", () => {
    over({ close: vi.fn() });
    expect(texts("footer")).toEqual(["New run"]);
    press("New run");
    expect(again).toHaveBeenCalledTimes(1);
    over({ isOwner: false, chat: <em>Bye</em> });
    expect(texts("footer")).toEqual(["The owner can begin a new run"]);
    expect(texts("h3")).toEqual(["Days survived", "Highlights", "Chat"]);
    holds("it is over, for a guest");
  });
});

describe("the line at the top, in the safehouse at night", () => {
  type LineProps = Parameters<typeof NightLine>[0];
  const line = (more: Partial<LineProps> = {}) => {
    const own = { run: nightOf(), page, me: "ann", here: people("ann", "bo"), making: null };
    draws(<NightLine {...{ ...own, isOwner: false, go }} {...more} />);
  };
  const says = () => texts("p > *");
  test("who still has to walk there", () => {
    line();
    expect(says()).toEqual(["Walk to NEXT DAY together", "Waiting for you and Bo"]);
    holds("they walk to the next day");
    line({ here: people("ann", "bo", "cy") });
    expect(says()[1]).toBe("Waiting for you, Bo and Cy");
    line({ here: people("ann", "bo", "cy"), run: nightOf({ yes: ["ann"] }), me: "cy" });
    expect(says()[1]).toBe("Waiting for Bo and you");
    line({ here: people("ann", "bo", "cy"), run: nightOf({ yes: ["ann", "cy"] }) });
    expect(says()[1]).toBe("Waiting for Bo");
    line({ here: people("ann") });
    expect(says()).toEqual(["Walk to NEXT DAY", "When you are ready"]);
  });
  test("all of them stand there: how long still, never more than it takes and never less than one", () => {
    const run = nightOf({ until: 2003, yes: ["ann", "bo"] });
    line({ run });
    expect(says()).toEqual(["Day 3 in 3", "Hold on"]);
    for (const [now, left] of [
      [2000.1, 3],
      [2001, 2],
      [2001.5, 2],
      [2002.5, 1],
      [2003.5, 1],
      // The clock of a page can be behind.
      [1990, 3],
    ] as const) {
      page.now = now;
      wait(250);
      expect(says()[0], `${now}`).toBe(`Day 3 in ${left}`);
    }
    page.now = 2001;
    wait(249);
    expect(says()[0]).toBe("Day 3 in 3");
    wait(1);
    expect(says()[0]).toBe("Day 3 in 2");
  });
  test("the city of tomorrow goes before that", () => {
    line({ making: 0.256, run: nightOf({ until: 2003 }) });
    expect(says()).toEqual(["Making the city of tomorrow", "26%"]);
    line({ making: 0 });
    expect(says()[1]).toBe("0%");
  });
  test("the owner can go on without the others, unless there is nobody, or it goes on by itself", () => {
    page.now = 9000;
    const can = (more: Partial<LineProps>) => {
      line({ isOwner: true, ...more });
      wait(500);
      return texts("button").length;
    };
    expect(can({})).toBe(1);
    press("Begin without them");
    expect(go).toHaveBeenCalledTimes(1);
    expect(can({ isOwner: false })).toBe(0);
    expect(can({ making: 0 })).toBe(0);
    expect(can({ run: nightOf({ until: 9002 }) })).toBe(0);
    expect(can({ here: people("ann") })).toBe(0);
  });
});

describe("the page of the owner keeps the game", () => {
  const keeps = (world: object | null) =>
    vi.spyOn(shell, "useWorldSave").mockReturnValue(world as shell.WorldSaveApi | null);
  test("once after every day, and once more when that was the last one", () => {
    const saveDayEnd = vi.fn(async () => {});
    keeps({ saveDayEnd });
    draws(<KeepsDay day={1} over={false} />);
    draws(<KeepsDay day={1} over={false} />);
    // The same one, as another object.
    keeps({ saveDayEnd });
    draws(<KeepsDay day={1} over={false} />);
    expect(saveDayEnd.mock.calls).toEqual([[{ ended: false }]]);
    draws(<KeepsDay day={2} over={false} />);
    draws(<KeepsDay day={2} over />);
    draws(<KeepsDay day={2} over />);
    expect(saveDayEnd.mock.calls.slice(1)).toEqual([[{ ended: false }], [{ ended: true }]]);
  });
  test("as soon as it can, and nobody hears that it went wrong", async () => {
    keeps(null);
    draws(<KeepsDay day={1} over={false} />);
    const saveDayEnd = vi.fn(async () => {
      throw new Error("the disk is full");
    });
    keeps({ saveDayEnd });
    draws(<KeepsDay day={1} over={false} />);
    expect(saveDayEnd).toHaveBeenCalledTimes(1);
    await act(async () => {});
    expect(screen.box.innerHTML).toBe("");
  });
});
