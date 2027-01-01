// @vitest-environment jsdom
/** The sign of a stop and the next stops on board, for two who travel: one waits where the other rides away. Drawn as the game does it: by `HUD`. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test } from "vitest";
import { HUD } from "../../designer/hudparts";
import type { HudNow } from "../../designer/part";
import type { Seen } from "../../designer/seen";
import { outline } from "../../designer/testscreen";
import type { Departure } from "../../traffic/departures";
import type { Board } from "./types";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
let box: HTMLElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

/** Both parts at once, as they stand in the list. */
function shows(seen: Partial<Seen>): string[] {
  const own = HUD.filter(({ id }) => id === "next stops" || id === "departures");
  expect(own.map(({ id }) => id)).toEqual(["next stops", "departures"]);
  const now = { seen: { ride: null, board: null, ...seen } } as unknown as HudNow;
  act(() => root.render(own.map(({ id, Show }) => <Show key={id} {...now} />)));
  return [...box.children].flatMap((el) => outline(el));
}
const departure = (title: string, more: Partial<Departure> = {}): Departure => ({
  ...{ title, towards: "North", system: "metro", colour: [255, 92, 160], in: 40, after: 100 },
  ...{ via: [], ...more },
});
const board = (list: Departure[], more: Partial<Board> = {}): Board => ({
  ...{ name: "Market", list },
  ...more,
});

test("in the street there is nothing", () => {
  expect(shows({})).toEqual([]);
});

test("what comes: when, in which colour, and where it stops after this", () => {
  const list = [
    departure("M1", { in: 0.4, via: ["North"] }),
    departure("M1", { towards: "South", in: 59.2, via: ["South", "Pier"] }),
    departure("M2", { towards: "Deep", in: 89, colour: [1, 2, 3] }),
    departure("M2", { towards: "Far", in: 91 }),
    departure("T1", { in: 1 }),
    departure("T2"),
  ];
  // No more than five.
  expect(shows({ board: board(list) })).toEqual([
    "section.cod-play-board[aria-label=Departures]",
    `  strong "Market"`,
    "  ul",
    "    li",
    `      b[style=background: rgb(255, 92, 160);] "M1"`,
    `      span "North"`,
    `      time "now"`,
    `      small "North"`,
    "    li",
    `      b[style=background: rgb(255, 92, 160);] "M1"`,
    `      span "South"`,
    `      time "60 s"`,
    `      small "South · Pier"`,
    "    li",
    `      b[style=background: rgb(1, 2, 3);] "M2"`,
    `      span "Deep"`,
    `      time "1 min"`,
    "    li",
    `      b[style=background: rgb(255, 92, 160);] "M2"`,
    `      span "Far"`,
    `      time "2 min"`,
    "    li",
    `      b[style=background: rgb(255, 92, 160);] "T1"`,
    `      span "North"`,
    `      time "1 s"`,
  ]);
});

test("an empty one says why", () => {
  expect(shows({ board: board([]) }).at(-1)).toBe(`  span "Nothing comes here now"`);
  expect(shows({ board: board([], { ends: false }) }).at(-1)).toBe(
    `  span "Nothing comes here now"`,
  );
  expect(shows({ board: board([], { ends: true }) }).at(-1)).toBe(
    `  span "Last stop. Get on at the other side"`,
  );
});

test("on board: every stop once more when it comes back there, each in its own row", () => {
  const stops = [
    { name: "North", seconds: 12 },
    { name: "North", seconds: 24 },
    { name: "Market", seconds: 75 },
  ];
  expect(shows({ ride: { title: "M1", next: "Next: North", stops } })).toEqual([
    "section.cod-play-board[aria-label=Next stops]",
    "  ol",
    "    li",
    `      span "North"`,
    `      time "12 s"`,
    "    li",
    `      span "North"`,
    `      time "24 s"`,
    "    li",
    `      span "Market"`,
    `      time "1 min"`,
  ]);
  // The first one is passed: the row of the second one stays the same on the page.
  const [, , market] = box.querySelectorAll("li");
  shows({ ride: { title: "M1", next: "Next: North", stops: stops.slice(1) } });
  expect([...box.querySelectorAll("li")].at(-1)).toBe(market);
  // And who gets off has the sign of the stop, and no next stops.
  expect(shows({ board: board([]) })[0]).toBe("section.cod-play-board[aria-label=Departures]");
});
