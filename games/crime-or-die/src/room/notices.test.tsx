// @vitest-environment jsdom
/**
 * What comes up on the screen of a room by itself when something happened: at the bank, with a wanted car, in a shop, or with a job on their
 * own list. That it stands at its place among the rest, and what the day says by itself: `board.test.tsx`.
 */
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { saysOf } from "../features/hitlist/rules";
import type { Hit } from "../features/hitlist/types";
import type { Run } from "../play/run";
import type { BoardNow } from "./boardpart";
import { BESIDE, NEWS, OVER, saysOf as partsSay } from "./boardparts";
import type { RoomPage } from "./page";
import { newRun } from "./run";
import type { TownEvent } from "./wire";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
let box: HTMLElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  box = document.createElement("div");
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

/** Out of its list, as the board has it. */
const Show = NEWS.find(({ id }) => id === "notices")?.Show as ComponentType<BoardNow>;
/** Of a page only what a notice asks for: whose it is, and how late it is there. */
const page = { me: "ann", now: 100 } as Record<string, unknown> & { me: string; now: number };
const NAMES: Record<string, string> = { ann: "Ann", bo: "Bo" };
/** It is over, so the day says nothing by itself. */
const quiet = (more: Partial<Run> = {}): Run => ({
  ...newRun({ difficulty: "normal", growth: "step", minutes: 10 }, 0, 2),
  ...{ phase: "night", day: 2, quota: 5000, ...more },
});
const ALL = [...BESIDE, ...NEWS, ...OVER];
const SAYS = partsSay(ALL);
function shows(run: Run | null, more: Partial<BoardNow> = {}) {
  const nameOf = (id: string) => NAMES[id] ?? "?";
  const now = { page, world: {}, inside: true, run, nameOf, says: SAYS };
  act(() => root.render(<Show {...({ ...now, ...more } as unknown as BoardNow)} />));
}
/** The page heard of this. */
function tells(e: TownEvent) {
  act(() => (page as unknown as Pick<RoomPage, "onNews">).onNews?.(e));
}
const line = () => box.querySelector("p");
const says = () => [...box.querySelectorAll("p > *")].map((el) => el.textContent);

const HIT: Hit = {
  ...{ kind: "escape", text: 0, pays: 1500, x: 0, y: 0, state: "on", until: 0 },
};

test("somebody was at the bank: how much, and what is still to go", () => {
  shows(quiet({ banked: 700, total: 700 }));
  tells({ k: "banked", by: "bo", much: 700 });
  expect(says()).toEqual(["Bo brought $700 to the bank", "$4,300 to go"]);
  const before = line();
  // The same news again is the same line. Once there is more in the bank it comes up again, also with the same words.
  tells({ k: "banked", by: "bo", much: 700 });
  expect(line()).toBe(before);
  shows(quiet({ banked: 700, total: 1400 }));
  tells({ k: "banked", by: "bo", much: 700 });
  expect(line()).not.toBe(before);
  shows(quiet({ banked: 4999, total: 4999 }));
  tells({ k: "banked", by: "ann", much: 9 });
  expect(says()).toEqual(["You brought $9 to the bank", "$1 to go"]);
  shows(quiet({ banked: 5000, total: 5000 }));
  tells({ k: "banked", by: "ann", much: 1 });
  expect(says()).toEqual(["You brought $1 to the bank", "The quota is there"]);
});

test("who roams free has no bank, and so no word about it", () => {
  shows(null);
  tells({ k: "banked", by: "bo", much: 700 });
  expect(line()).toBeNull();
});

test("somebody sold a car that was wanted", () => {
  shows(null);
  tells({ k: "wish", by: "bo", name: "merrow", much: 2100 });
  expect(says()).toEqual(["Bo sold a wanted Merrow", "$2,100. Somebody is very happy"]);
  const before = line();
  // Half a second later is another moment, and less than that is not.
  page.now = 100.4;
  tells({ k: "wish", by: "bo", name: "merrow", much: 2100 });
  expect(line()).toBe(before);
  page.now = 100.6;
  tells({ k: "wish", by: "bo", name: "merrow", much: 2100 });
  expect(line()).not.toBe(before);
  tells({ k: "wish", by: "ann", name: "merrow", much: 3 });
  expect(says()[0]).toBe("You sold a wanted Merrow");
  page.now = 100;
});

test("somebody emptied a till", () => {
  shows(null);
  tells({ k: "till", by: "bo", name: "Joe's Guns", much: 812 });
  expect(says()).toEqual(["Bo took $812 from Joe's Guns", "It is closed for today"]);
  const before = line();
  page.now = 103;
  tells({ k: "till", by: "ann", name: "Joe's Guns", much: 812 });
  expect(says()[0]).toBe("You took $812 from Joe's Guns");
  expect(line()).not.toBe(before);
  page.now = 100;
});

test("something changed about a job on their own list, and nothing about that of somebody else", () => {
  shows(null);
  tells({ k: "hit", to: "bo", hit: HIT, what: "done" });
  expect(line()).toBeNull();
  tells({ k: "hit", to: "ann", hit: HIT, what: "done" });
  expect(says()).toEqual(["Job done: $1,500", saysOf(HIT).title]);
  const before = line();
  // That it begins they know themselves, so what was there stays.
  tells({ k: "hit", to: "ann", hit: HIT, what: "on" });
  expect(line()).toBe(before);
  tells({ k: "hit", to: "ann", hit: HIT, what: "lost" });
  expect(says()).toEqual(["They were faster", "Four lights again, and then away"]);
  const lost = line();
  page.now = 109;
  tells({ k: "hit", to: "ann", hit: HIT, what: "lost" });
  expect(line()).not.toBe(lost);
  page.now = 100;
});

test("no two parts say something of the same event, and each has a name of its own", () => {
  const names = ALL.flatMap(({ says }) => Object.keys(says ?? {}));
  expect(names).toEqual(expect.arrayContaining(["banked", "hit", "till", "wish"]));
  expect(new Set(names).size).toBe(names.length);
  expect(new Set(ALL.map(({ id }) => id)).size).toBe(ALL.length);
  // A part that shows nothing and says nothing is in there for nothing.
  expect(ALL.filter(({ Show, says }) => !Show && !says)).toEqual([]);
});

test("nothing for what everybody only sees in the city", () => {
  shows(null);
  tells({ k: "left", id: "bo" });
  expect(line()).toBeNull();
  // Nor for an event that nobody knows, whatever it is called.
  for (const k of ["nothing", "constructor", "toString", "__proto__"]) {
    expect(() => tells({ k } as unknown as TownEvent), k).not.toThrow();
    expect(line(), k).toBeNull();
  }
});

test("only while they are in the city, and nobody listens any more when they are not", () => {
  shows(null);
  tells({ k: "till", by: "bo", name: "Joe's Guns", much: 812 });
  shows(null, { inside: false });
  expect(line()).toBeNull();
  shows(null, { world: null });
  tells({ k: "till", by: "bo", name: "Another one", much: 5 });
  shows(null);
  expect(says()[0]).toBe("Bo took $812 from Joe's Guns");
});
