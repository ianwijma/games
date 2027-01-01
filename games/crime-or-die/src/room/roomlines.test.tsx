// @vitest-environment jsdom
/** The lines at the top of a room, and their order on the page. That is also the order in which a screen reader reads them. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { Hit } from "../features/hitlist/types";
import { type JobNow, NO_JOBS } from "../features/jobs/types";
import type { RaceSight } from "../features/races/types";
import type { World } from "../play/world";
import type { LinePart } from "./linepart";
import { LINES } from "./lines";
import type { RoomPage } from "./page";
import { RoomLines } from "./roomlines";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** The clock of the city. */
const NOW = 100;
const JOB: JobNow = {
  ...{ id: "snow-day", crew: ["p0"], phase: "asks", until: NOW + 20, step: "find" },
  ...{ total: 6, enough: 3, brought: 0, lost: 0, got: 0, safe: 100, pay: 0, each: 0 },
};
const RACE: RaceSight = {
  ...{ phase: "asks", kind: "race", mine: false, by: "p0", time: 12, lap: 1, laps: 2 },
  ...{ next: 0, place: 1, of: 2, medals: [60, 70, 80], best: 0, foes: [], end: null },
};
const HIT: Hit = { kind: "escape", text: 0, pays: 50, x: 0, y: 0, state: "on", until: 0 };
/** What moves in later. It says what it was given. */
const STAND_IN: LinePart = {
  id: "stand-in",
  Line: ({ page, name }) => {
    const says = `${name("p1")} at ${page.world?.score}`;
    return createElement("section", { "aria-label": "Of the list" }, says);
  },
};

let place: HTMLElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  place = document.createElement("div");
  document.body.append(place);
  root = createRoot(place);
  // Behind the boat race, and before their own list.
  (LINES as LinePart[]).splice(-1, 0, STAND_IN);
});
afterEach(() => {
  act(() => root.unmount());
  place.remove();
  (LINES as LinePart[]).splice(LINES.indexOf(STAND_IN), 1);
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

/** Draws them for somebody to whom all of this happens. Gives the name of every line. */
function shows({
  job = null as JobNow | null,
  race = null,
  ...world
}: Partial<Record<keyof World, unknown>>) {
  const town = { systems: { races: { sight: () => race } } };
  const page = { world: { score: 7, town, hits: [], ...world }, now: NOW };
  act(() =>
    root.render(
      <RoomLines
        jobs={{ ...NO_JOBS, now: job as JobNow | null }}
        page={page as unknown as RoomPage}
        me="p1"
        here={2}
        name={(id) => `Player ${id}`}
        wants={() => {}}
      />,
    ),
  );
  return [...place.children].map((el) => el.getAttribute("aria-label"));
}

describe("the lines of a room", () => {
  test("stand below each other in this order: a job, those of the list with the boat race first, and their own", () => {
    expect(shows({ job: JOB, race: RACE, hits: [HIT] })).toEqual([
      ...["Snow Day", "Boat race", "Of the list", "Your hit list"],
    ]);
    expect(place.children[2]?.textContent).toBe("Player p1 at 7");
  });
  test("are not there when there is nothing to say", () => {
    expect(shows({})).toEqual(["Of the list"]);
  });
});
