// @vitest-environment jsdom
/** The app about the day, word by word, at every moment of one. A code for the whole HTML of each state is stored in `app-today.json`. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { dayNow } from "../../play/run";
import type { RoomPage } from "../../room/page";
import { Today } from "./app-today";
import pins from "./app-today.json";
import { onScreen, runOf } from "./testscreen";

const screen = onScreen();
const { draws, wait, texts, button, press } = screen;
const holds = (what: string) => {
  expect(Object.keys(pins)).toContain(what);
  expect(screen.code(), what).toBe((pins as Record<string, number>)[what]);
};

/** Of a page only how late it is, and the wind over its sea. */
const page = { now: 0, world: null } as unknown as RoomPage & { now: number };
const blows = (air: readonly [number, number] | null) =>
  Object.assign(page, { world: { town: { sea: { air } } } });
const [say, read] = [vi.fn(), vi.fn()];
beforeEach(() => {
  Object.assign(page, { now: 1100, world: null });
  for (const one of [say, read]) one.mockClear();
});
type TodayProps = Parameters<typeof Today>[0];
const shows = (run: TodayProps["run"], more: Partial<TodayProps> = {}) =>
  draws(<Today {...{ run, page, me: "ann", here: ["ann", "bo"], say, read }} {...more} />);
/** The clock and what stands beside it, the lines, what the button says, and the note. */
const clock = () => texts(".cod-today-clock > *");
const lines = () => texts("dl > div");
const note = () => texts(".cod-app-note")[0];

describe("how the day stands, for the top of the screen", () => {
  test("by day it counts down, and it stands still as long as all of them are inside", () => {
    const run = runOf({ banked: 300 });
    expect(dayNow(run, 1100)).toEqual({
      ...{ day: 2, waits: false, left: 500, banked: 300, quota: 7500 },
    });
    expect(dayNow(run, 1700).left).toBe(0);
    // Of another length than that of the day before.
    const waits = runOf({ day: 3, until: 0, rules: { ...run.rules, minutes: 20 } });
    expect(dayNow(waits, 1100)).toMatchObject({ day: 3, waits: true, left: 1200 });
  });
  test("at any other moment there is no clock", () => {
    for (const phase of ["wait", "night", "over"] as const) {
      const run = runOf({ phase, until: phase === "wait" ? 1110 : 0 });
      expect(dayNow(run, 1100), phase).toMatchObject({ waits: false, left: null });
    }
  });
});

test("its clock is big, and no rule for the apps of the phone makes it small again (decision 599)", () => {
  // In the order in which the page has them: see `sheets` in `structure.json`. Vitest empties a style sheet that is imported.
  // Whoever reads another one here adds it to `LOOKS` in `scripts/tests-to-run.mjs`.
  const all = ["../../designer/sheet/phone.css", "./hud-night.css"].map((file) => {
    const sheet = document.createElement("style");
    sheet.textContent = readFileSync(join(import.meta.dirname, file), "utf8");
    document.head.append(sheet);
    return sheet;
  });
  draws(
    <div className="cod-designer">
      <div className="cod-play">
        <div className="cod-app">
          <Today {...{ run: runOf({}), page, me: "ann", here: ["ann"], say, read }} />
          <p className="cod-app-rule">
            <strong>Of another app</strong>
          </p>
        </div>
      </div>
    </div>,
  );
  const bold = [...screen.box.querySelectorAll("strong")];
  const sizes = bold.map((el) => getComputedStyle(el).fontSize);
  for (const sheet of all) sheet.remove();
  expect(sizes).toEqual(["34px", "17px"]);
});

describe("the app, by day", () => {
  test("nobody went out yet", () => {
    shows(runOf({ until: 0 }));
    expect(texts("h3")).toEqual(["Day 2"]);
    expect(clock()).toEqual(["10:00", "not begun yet"]);
    expect(note()).toBe("The clock starts when the first of you goes out.");
    holds("nobody went out");
    shows(runOf({ until: 0, day: 3 }), { here: ["ann"] });
    expect(texts("h3")).toEqual(["Day 3"]);
    expect(note()).toBe("The clock starts when you go out.");
  });

  test("the quota is not there yet", () => {
    shows(runOf({ banked: 2300 }));
    expect(clock()).toEqual(["8:20", "until 23:00"]);
    expect(lines()).toEqual([
      ...["In the bank today$2,300", "Quota for 2 players$7,500", "Still to bring$5,200"],
    ]);
    expect(button("End the day").disabled).toBe(true);
    expect(note()).toMatch(/^Only what is in the bank counts\./);
    holds("not enough yet");
  });

  test("it is there: they can end the day, and take that back", () => {
    shows(runOf({ banked: 7500 }));
    expect(lines()[2]).toBe("More than you need$0");
    expect(button("End the day").disabled).toBe(false);
    expect(note()).toMatch(/^0 of 2 want to end the day\./);
    holds("the quota is there");
    press("End the day");
    // Bo wants it too, and is not who plays here. Cy does as well, and is not connected.
    shows(runOf({ banked: 9000, yes: ["bo", "cy"] }));
    expect(lines()[2]).toBe("More than you need$1,500");
    expect(note()).toMatch(/^1 of 2 want/);
    expect(button("End the day").getAttribute("aria-pressed")).toBe("false");
    shows(runOf({ banked: 9000, yes: ["ann"] }));
    expect(button("No, not yet").getAttribute("aria-pressed")).toBe("true");
    press("No, not yet");
    expect(say.mock.calls).toEqual([[true], [false]]);
    holds("they want to end it");
    // Who only looks wants nothing.
    shows(runOf({ banked: 9000, yes: ["ann"] }), { me: null });
    button("End the day");
  });

  test("who is alone loses what they still have", () => {
    shows(runOf({ banked: 9000, crew: 1 }), { here: ["ann"] });
    expect(lines()[1]).toBe("Quota for 1 player$7,500");
    expect(note()).toMatch(/^What you still have on you is lost/);
    holds("alone");
  });

  test("the clock runs on while they look at it, and is that of the city", () => {
    shows(runOf());
    page.now = 1101;
    wait(499);
    expect(clock()[0]).toBe("8:20");
    wait(1);
    expect(clock()[0]).toBe("8:19");
    page.now = 1599.5;
    wait(500);
    expect(clock()[0]).toBe("0:01");
    // Before the first picture there is no page: then as long as the day is.
    shows(runOf(), { page: null });
    expect(clock()[0]).toBe("10:00");
  });
});

describe("the app, at any other moment", () => {
  test("they still say where it begins", () => {
    shows(runOf({ phase: "wait", until: 0 }));
    expect(clock()).toEqual(["Not begun yet"]);
    expect(texts("button")).toEqual(["End the day"]);
  });
  test("at night it is done, and there is nothing to end", () => {
    shows(runOf({ phase: "night", until: 0, banked: 8000 }));
    expect(clock()).toEqual(["Done"]);
    expect(texts("button")).toEqual([]);
    expect(note()).toBe("The next day begins when everybody stands on NEXT DAY, in the safehouse.");
    holds("at night");
  });
});

test("the wind, once there is a sea", () => {
  shows(runOf());
  expect(lines()).toHaveLength(3);
  blows([0, 5]);
  shows(runOf());
  expect(lines()[3]).toBe("WindA storm, from the north");
  blows([-2, 0]);
  shows(runOf());
  expect(lines()[3]).toBe("WindLight, from the east");
  holds("with wind");
});

test("what is new in it is read when they open it, and again when something comes in", () => {
  shows(runOf());
  shows(runOf({ banked: 10 }));
  wait(5000);
  expect(read).toHaveBeenCalledTimes(1);
  const second = vi.fn();
  shows(runOf(), { read: second });
  expect([read.mock.calls.length, second.mock.calls.length]).toEqual([1, 1]);
});
