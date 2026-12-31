// @vitest-environment jsdom
/** The line of a boat race: what it says in every phase, and what they hear. When it is there at all: `room/roomlines.test.tsx`. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { World } from "../../play/world";
import type { LineNow } from "../../room/linepart";
import { mixer } from "../../sound/mixer";
import { placeText, RACES, timeText } from "./hud";
import type { RaceSight } from "./types";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

const SIGHT: RaceSight = {
  ...{ phase: "on", kind: "race", mine: true, by: "p0", time: 64.24, lap: 1, laps: 2, next: 3 },
  ...{ place: 2, of: 5, medals: [42.5, 47, 54.5], best: 0, foes: [4, 5, 6, 7], end: null },
};
const END: NonNullable<RaceSight["end"]> = {
  ...{ place: 1, time: 60.55, pay: 1450, medal: "none", record: false },
};

let place: HTMLElement;
let root: Root;
/** What the page knows now. The line looks at it by itself. */
let race: RaceSight | null;
let heard: string[];
beforeEach(() => {
  vi.useFakeTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
  [race, heard] = [null, []];
  vi.spyOn(mixer, "play").mockImplementation((name) => void heard.push(name));
  // Somebody new every time, as in another city: a line that keeps the first one shows the race of the last city.
  const page = {
    get world() {
      const sight = race;
      return { town: { systems: { races: { sight: () => sight } } } } as unknown as World;
    },
  };
  const { Line } = RACES;
  // It needs no more of what a line gets.
  const now = { page, name: (id: string) => `Player ${id}` } as unknown as LineNow;
  act(() => root.render(<Line {...now} />));
});
afterEach(() => {
  act(() => root.unmount());
  place.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

/** Somebody sees this for a tenth of a second. */
function shows(more: Partial<RaceSight> | null) {
  race = more && { ...SIGHT, ...more };
  act(() => vi.advanceTimersByTime(100));
  return place.innerHTML;
}
/** What the line says: the big words, and the small ones behind it. */
function says(more: Partial<RaceSight>) {
  shows(more);
  const line = place.querySelector("section");
  return (
    line && [line.querySelector("strong"), line.querySelector("span")].map((e) => e?.textContent)
  );
}
const count = () => place.querySelector(".cod-race-count");

describe("the line of a race", () => {
  test("says a time and a place in words", () => {
    const times = [0, 4.24, 4.25, 59.94, 59.95, 60, 64.24, 600.04];
    expect(times.map(timeText)).toEqual([
      ...["0.0", "4.2", "4.3", "59.9", "1:00.0", "1:00.0", "1:04.2", "10:00.0"],
    ]);
    expect([1, 2, 3, 4, 5].map(placeText)).toEqual(["1st", "2nd", "3rd", "4th", "5th"]);
  });

  test("asks friends, and tells who is in it how many there are", () => {
    expect(says({ phase: "asks", time: 11.2, of: 2 })).toEqual([
      "Boat race",
      "2 in. Starts in 12 s",
    ]);
    expect(says({ phase: "asks", time: 11, mine: false })).toEqual([
      ...["Player p0 starts a boat race", "11 s to sail into the ring at the buoys"],
    ]);
    expect(place.innerHTML).toBe(
      '<section class="cod-job" data-kind="race" aria-label="Boat race"><p role="status">' +
        "<strong>Player p0 starts a boat race</strong>" +
        "<span>11 s to sail into the ring at the buoys</span></p></section>",
    );
    expect(count()).toBeNull();
  });

  test("is only there for who is in it, once it counts down", () => {
    for (const phase of ["counts", "on", "over"] as const) {
      expect(shows({ phase, mine: false, end: END }), phase).toBe("");
    }
    expect(shows(null)).toBe("");
    expect(heard).toEqual([]);
  });

  test("says the place, the lap and the time while they race", () => {
    expect(says({})).toEqual(["2nd", "of 5. Lap 1 of 2, 1:04.2"]);
    expect(says({ phase: "counts", time: 2.4 })).toEqual(["2nd", "of 5. Lap 1 of 2, 0.0"]);
    shows({});
    // Nobody reads this one out: it is another one all the time.
    expect(place.innerHTML).toBe(
      '<section class="cod-job" data-kind="race" aria-label="Boat race"><p>' +
        "<strong>2nd</strong><span>of 5. Lap 1 of 2, 1:04.2</span></p></section>",
    );
  });

  test("against the clock says the time, the next medal and their best", () => {
    const clock = (more: Partial<RaceSight>) => says({ kind: "clock", ...more });
    expect(clock({ time: 42.5 })).toEqual(["42.5", "Gold: 42.5"]);
    expect(clock({ time: 42.6 })).toEqual(["42.6", "Silver: 47.0"]);
    expect(clock({ time: 47 })).toEqual(["47.0", "Silver: 47.0"]);
    expect(clock({ time: 47.1 })).toEqual(["47.1", "Bronze: 54.5"]);
    expect(clock({ time: 54.5 })).toEqual(["54.5", "Bronze: 54.5"]);
    expect(clock({ time: 54.6, best: 0.4 })).toEqual(["54.6", "No medal any more, your best 0.4"]);
    expect(clock({ phase: "counts", time: 2.4, best: 61 })).toEqual([
      ...["0.0", "Gold: 42.5, your best 1:01.0"],
    ]);
  });

  test("says at the end what it was worth", () => {
    const end = (more: Partial<typeof END>, kind: RaceSight["kind"] = "race") =>
      says({ phase: "over", kind, end: { ...END, ...more } });
    expect(end({})).toEqual(["1st of 5, $1,450", "1:00.6"]);
    expect(end({ place: 4, pay: 0 })).toEqual(["4th of 5", "1:00.6"]);
    expect(end({ medal: "none", pay: 0 }, "clock")).toEqual(["No medal", "1:00.6"]);
    const medals = (["bronze", "silver", "gold"] as const).map((medal) =>
      end({ medal, pay: 100, record: true }, "clock"),
    );
    expect(medals).toEqual([
      ["Bronze, $100", "1:00.6, your best lap"],
      ["Silver, $100", "1:00.6, your best lap"],
      ["Gold, $100", "1:00.6, your best lap"],
    ]);
    shows({ phase: "on", end: { ...END, pay: 0 } });
    expect(place.innerHTML).toBe(
      '<section class="cod-job" data-kind="race" data-end="yes" aria-label="Boat race">' +
        '<p role="status"><strong>1st of 5</strong><span>1:00.6</span></p></section>',
    );
  });
});

describe("three, two, one", () => {
  test("is there from three seconds on, and they can go for a second after the start", () => {
    const told = (more: Partial<RaceSight>) => {
      shows(more);
      return count()?.textContent ?? null;
    };
    const down = [3.6, 3.01, 3, 2.01, 2, 1, 0.4, 0].map((time) => told({ phase: "counts", time }));
    expect(down).toEqual([null, null, "3", "3", "2", "1", "1", null]);
    expect([0, 1.09, 1.1].map((time) => told({ time }))).toEqual(["Go!", "Go!", null]);
    expect(told({ phase: "over", time: 0.5 })).toBeNull();
    // It stands before the line, and what says "Go!" looks different.
    shows({ phase: "counts", time: 2.4 });
    expect(place.firstElementChild?.outerHTML).toBe('<p class="cod-race-count">3</p>');
    shows({ time: 0.2 });
    expect(place.firstElementChild?.outerHTML).toBe(
      '<p class="cod-race-count" data-go="true">Go!</p>',
    );
  });

  test("is another element for every number, so it comes in again", () => {
    shows({ phase: "counts", time: 2.4 });
    const three = count();
    shows({ phase: "counts", time: 2.3 });
    expect(count()).toBe(three);
    shows({ phase: "counts", time: 1.9 });
    expect(count()).not.toBe(three);
  });

  test("is heard once for each number, and then a whistle", () => {
    for (const time of [3.6, 3, 2.9, 2.5, 2, 1.5, 1, 0.1]) shows({ phase: "counts", time });
    expect(heard).toEqual(["ping", "ping", "ping"]);
    for (const time of [0, 0.5, 1, 1.2, 8]) shows({ time });
    expect(heard).toEqual(["ping", "ping", "ping", "whistle"]);
    // The next race counts again.
    shows(null);
    shows({ phase: "counts", time: 2.9 });
    expect(heard).toEqual(["ping", "ping", "ping", "whistle", "ping"]);
  });
});

describe("the end is heard once", () => {
  const hears = (more: Partial<typeof END>, kind: RaceSight["kind"] = "race") => {
    shows(null);
    heard.length = 0;
    const end = { ...END, ...more };
    shows({ kind, time: 60, end });
    // As soon as they are there. The rest can still sail for forty seconds, and then nothing is heard again.
    const atOnce = heard.join();
    shows({ kind, phase: "over", time: 9, end: { ...end } });
    expect(heard.join()).toBe(atOnce);
    return atOnce;
  };
  test("as a win, as money, or as nothing", () => {
    expect(hears({})).toBe("win");
    expect(hears({ place: 2 })).toBe("pays");
    expect(hears({ place: 1, pay: 0 })).toBe("no");
    expect(hears({ place: 5, pay: 0 })).toBe("no");
    expect(hears({ medal: "gold", pay: 0 }, "clock")).toBe("win");
    expect(hears({ medal: "silver" }, "clock")).toBe("pays");
    expect(hears({ medal: "silver", pay: 0 }, "clock")).toBe("no");
  });
});

test("the line looks ten times a second", () => {
  race = SIGHT;
  act(() => vi.advanceTimersByTime(99));
  expect(place.innerHTML).toBe("");
  act(() => vi.advanceTimersByTime(1));
  expect(place.innerHTML).toContain("2nd");
});
