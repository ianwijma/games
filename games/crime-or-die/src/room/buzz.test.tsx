// @vitest-environment jsdom
/**
 * The message about the day that comes out of their phone by itself: when it comes, how long it stays, what somebody answers, and when there
 * is something new in the app. What it says is in `card.test.ts`. A code for the whole HTML of each kind is stored in `buzz.json`.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { BuzzCard } from "../features/day/hud-message";
import { onScreen, people, runOf } from "../features/day/testscreen";
import type { Run } from "../play/run";
import { useBuzz } from "./buzz";
import pins from "./buzz.json";
import type { Buzz } from "./card";
import type { RoomPage } from "./page";

const screen = onScreen();
const { draws, wait, texts, press } = screen;
const holds = (what: string) => {
  expect(Object.keys(pins)).toContain(what);
  expect(screen.code(), what).toBe((pins as Record<string, number>)[what]);
};

/** Of a page whether they stand on NEXT DAY, and what they have on them. */
const world = { stands: false, score: 0, waitsAtGo: () => world.stands };
const page = { world } as unknown as RoomPage;
const say = vi.fn();
let buzz: Buzz;
beforeEach(() => {
  Object.assign(world, { stands: false, score: 0 });
  Object.assign(page, { world });
  say.mockClear();
});
type Given = { on?: RoomPage | null; me?: string | null; here?: ReturnType<typeof people> };
function Shows({
  run,
  on = page,
  me = "ann",
  here = people("ann", "bo"),
}: Given & { run: Run | null }) {
  buzz = useBuzz(on, run, me, here);
  return <BuzzCard buzz={buzz} say={say} />;
}
const shows = (run: Run | null, more: Given = {}) => draws(<Shows run={run} {...more} />);
const title = () => texts("strong")[0] ?? null;
const card = () => screen.box.querySelector("aside");
const made = (more: Partial<Run> = {}) => runOf({ banked: 9000, ...more });

describe("the quota is there", () => {
  test("it comes when what was at the bank is gone, and stays for 24 seconds", () => {
    shows(made());
    wait(3399);
    expect([title(), buzz.news]).toEqual([null, false]);
    wait(1);
    expect([title(), buzz.news]).toEqual(["Quota hit!", true]);
    holds("the quota is there");
    wait(23_999);
    expect(title()).toBe("Quota hit!");
    wait(1);
    // Nobody looked at it, so the app still has something new.
    expect([title(), buzz.news]).toEqual([null, true]);
    wait(60_000);
    expect([title(), buzz.news]).toEqual([null, true]);
    screen.does(buzz.read);
    expect(buzz.news).toBe(false);
  });

  test("the next day it comes again, also when they answered that of the day before", () => {
    shows(made());
    wait(3400);
    press("Keep going");
    expect([say.mock.calls.length, title(), buzz.news]).toEqual([0, null, false]);
    wait(60_000);
    expect(title()).toBeNull();
    shows(runOf({ phase: "night", banked: 9000 }));
    shows(runOf({ day: 3 }));
    wait(5000);
    expect([title(), buzz.news]).toEqual([null, false]);
    shows(made({ day: 3 }));
    wait(3400);
    expect([title(), buzz.news]).toEqual(["Quota hit!", true]);
    press("End the day");
    expect(say.mock.calls).toEqual([[true]]);
    expect([title(), buzz.news]).toEqual([null, false]);
  });

  test("who looked at the app before it came does not get it any more", () => {
    shows(made());
    wait(1000);
    screen.does(buzz.read);
    wait(30_000);
    expect([title(), buzz.news]).toEqual([null, false]);
  });
});

describe("a friend wants to go on", () => {
  test("that comes at once, and every friend more is another one", () => {
    const here = people("ann", "bo", "cy");
    shows(made({ yes: ["bo"] }), { here });
    expect(title()).toBeNull();
    wait(0);
    expect([title(), buzz.news]).toEqual(["Bo calls it a day", true]);
    holds("a friend");
    press("Not yet");
    expect([say.mock.calls.length, title(), buzz.news]).toEqual([0, null, false]);
    shows(made({ yes: ["bo", "cy"] }), { here });
    wait(0);
    expect([title(), buzz.news]).toEqual(["Bo and Cy call it a day", true]);
    press("Me too");
    expect(say.mock.calls).toEqual([[true]]);
    // The first of the two alone again: that one they answered.
    shows(made({ yes: ["bo"] }), { here });
    wait(0);
    expect([title(), buzz.news]).toEqual([null, false]);
    wait(30_000);
    expect([title(), buzz.news]).toEqual([null, false]);
  });

  test("two of them ran out, and neither comes back", () => {
    shows(made());
    wait(3400 + 24_000);
    shows(made({ yes: ["bo"] }));
    wait(0);
    expect(title()).toBe("Bo calls it a day");
    wait(24_000);
    expect(title()).toBeNull();
    // Bo takes it back, and says it again. Nobody looked at either of the two, so both are still new in the app.
    for (const yes of [[], ["bo"], []]) {
      shows(made({ yes }));
      wait(3400);
      expect([title(), buzz.news], yes.join()).toEqual([null, true]);
    }
  });

  test("while the one about the quota is still on its way: that one does not come any more", () => {
    shows(made());
    wait(1000);
    shows(made({ yes: ["bo"] }));
    wait(0);
    expect(title()).toBe("Bo calls it a day");
    wait(2400);
    expect(title()).toBe("Bo calls it a day");
    wait(20_000);
    expect(title()).toBe("Bo calls it a day");
  });

  test("it takes the place of what was there, and its time begins again", () => {
    shows(made());
    wait(3400 + 20_000);
    shows(made({ yes: ["bo"] }));
    wait(0);
    expect(title()).toBe("Bo calls it a day");
    wait(23_999);
    expect(title()).toBe("Bo calls it a day");
    wait(1);
    expect(title()).toBeNull();
    // Bo takes it back. What was there before that had not run out, so it comes again.
    shows(made());
    wait(3400);
    expect(title()).toBe("Quota hit!");
  });

  test("who said yes can take it back, and that is nothing new in the app", () => {
    shows(made({ yes: ["ann"] }));
    wait(0);
    expect([title(), buzz.news]).toEqual(["You call it a day", false]);
    holds("they said yes");
    press("Not yet after all");
    expect(say.mock.calls).toEqual([[false]]);
  });
});

describe("they stand on NEXT DAY", () => {
  test("it looks four times a second, and there is nothing to answer", () => {
    shows(made());
    wait(3400);
    world.stands = true;
    wait(99);
    expect(title()).toBe("Quota hit!");
    wait(1);
    wait(0);
    expect([title(), texts("button"), buzz.news]).toEqual(["Call it a day?", [], false]);
    holds("they stand there");
    world.stands = false;
    wait(250);
    wait(3400);
    expect(title()).toBe("Quota hit!");
  });

  test("their cash is in it, in whole dollars, and another amount is the same card", () => {
    Object.assign(world, { stands: true, score: 120.9 });
    shows(made());
    wait(250);
    wait(0);
    const before = card();
    expect(texts("p span")[0]).toContain("The $120 on you");
    world.score = 900;
    wait(250);
    expect(texts("p span")[0]).toContain("The $900 on you");
    expect(card()).toBe(before);
    // In another city nobody knows yet where they stand.
    Object.assign(page, { world: null });
    wait(250);
    wait(3400);
    expect([title(), texts("p span")[0]]).toEqual([
      ...["Quota hit!", "You can all call it a day early"],
    ]);
  });
});

test("without a page, without days, or without a player there is none", () => {
  for (const more of [{ on: null }, { me: null }]) {
    shows(made(), more);
    wait(4000);
    expect([title(), buzz.card, buzz.news]).toEqual([null, null, false]);
  }
  shows(null);
  wait(4000);
  expect([title(), buzz.news]).toEqual([null, false]);
  // To read nothing is nothing: what comes later is still new.
  screen.does(buzz.read);
  shows(made());
  wait(3400);
  expect([title(), buzz.news]).toEqual(["Quota hit!", true]);
});

test("another card is another one on the page, so it shakes again", () => {
  const here = people("ann", "bo", "cy");
  shows(made({ yes: ["bo"] }), { here });
  wait(0);
  const before = card();
  shows(made({ yes: ["bo"], banked: 9500 }), { here });
  wait(0);
  expect(card()).toBe(before);
  shows(made({ yes: ["bo", "cy"] }), { here });
  wait(0);
  expect(card()).not.toBe(before);
});
