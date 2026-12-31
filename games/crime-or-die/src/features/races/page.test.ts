/**
 * What a page makes of a boat race. The owner's device tells the time 15 times a second, and in between the page counts on by itself, in
 * each phase in its own way. What somebody wants only goes up: here nothing happens until there is news of it.
 */
import { describe, expect, test, vi } from "vitest";
import { withQuays } from "../../map/quays";
import type { Loose } from "../../play/loose";
import { HERE, pierCity, quiet } from "../../room/testnear";
import { Page } from "../../room/testroom";
import { packNear } from "../../room/wire";
import { RACE_ASKS, type RacePhase, type RaceSight } from "./types";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city = withQuays(pierCity(HERE.x + 20, HERE.y));

const SIGHT: RaceSight = {
  ...{ phase: "on", kind: "race", mine: true, by: "ann", time: 12.5, lap: 1, laps: 2, next: 3 },
  ...{ place: 2, of: 5, medals: [42.5, 47, 54.5], best: 50.25, foes: [4, 5, 6, 7], end: null },
};
const END = { place: 1, time: 60.5, pay: 450, medal: "none", record: false } as const;

/** A page that heard this a moment ago, and shows a picture so many seconds later. */
function pageAfter(seconds: number, race: RaceSight | null) {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet({ race })).text, "", []);
  const { now } = page.mirror;
  vi.spyOn(page.mirror, "now", "get").mockReturnValue(now + seconds);
  return page;
}
const seen = (seconds: number, race: Partial<RaceSight>) =>
  pageAfter(seconds, { ...SIGHT, ...race }).me.race;

describe("the clock of a race on a page", () => {
  test("stands where the owner's device said, right when the news comes in", () => {
    for (const phase of ["asks", "counts", "on", "over"] as RacePhase[]) {
      expect(seen(0, { phase })).toEqual({ ...SIGHT, phase });
    }
  });

  test("runs up while they race", () => {
    expect(seen(0.25, {})).toEqual({ ...SIGHT, time: 12.75 });
    // However often one picture asks for it: what the news said stays what it was.
    const page = pageAfter(0.25, SIGHT);
    expect([1, 2, 3].map(() => page.me.race?.time)).toEqual([12.75, 12.75, 12.75]);
  });

  test("runs down before the start and after the end, and never below nothing", () => {
    for (const phase of ["asks", "counts", "over"] as RacePhase[]) {
      expect(seen(0.25, { phase, time: 3 })?.time, phase).toBe(2.75);
      expect(seen(4, { phase, time: 3 })?.time, phase).toBe(0);
    }
  });

  test("stands still for who is there, while the others still sail. It runs down again when it is over", () => {
    expect(seen(0.25, { time: 60.5, end: END })).toEqual({ ...SIGHT, time: 60.5, end: END });
    expect(seen(0.25, { phase: "over", time: 9, end: END })?.time).toBe(8.75);
  });

  test("is not there without a race, and is gone as soon as the news says so", () => {
    expect(pageAfter(0, null).me.race).toBeNull();
    const page = pageAfter(0, SIGHT);
    expect(page.me.race).toEqual(SIGHT);
    page.hears(100.1, 100.1, packNear(quiet({ race: null })).text, "", []);
    expect(page.me.race).toBeNull();
  });

  test("begins again with every news", () => {
    const page = pageAfter(5, SIGHT);
    expect(page.me.race?.time).toBe(17.5);
    page.hears(100.1, 100.1, packNear(quiet({ race: { ...SIGHT, time: 17.25 } })).text, "", []);
    expect(page.me.race?.time).toBe(17.25);
  });
});

describe("what somebody on a page wants with a race", () => {
  test("goes up as a report, and here it only says that it did", () => {
    const page = pageAfter(0, null);
    for (const what of RACE_ASKS) expect(page.me.asksRace(what)).toBe(true);
    expect(page.mirror.controls([60, 40]).r).toEqual(RACE_ASKS.map((_, n) => ["race", n]));
    expect(page.me.race).toBeNull();
    // Also not when a boat lies in the ring: no race begins in the town of a page.
    vi.spyOn(page.mirror.systems.races, "inRing").mockReturnValue({} as Loose);
    expect(page.me.canRace).toBe(true);
    expect(page.me.enters()).toBe(true);
    expect(page.me.race).toBeNull();
    expect(page.mirror.loose).toEqual([]);
  });
});
