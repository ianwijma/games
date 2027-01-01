/**
 * The cars that somebody wants in a round (row 135): when there is a new list, where the cars on it are hidden, and what everybody hears
 * of it. What is on a list and what it pays, without a round: `rules-wanted.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { Rgb } from "../../drive/vehicles";
import type { Loose } from "../../play/loose";
import type { LiveCity } from "../../room/city";
import { tellsPage } from "../../room/tells";
import { about, TestDay } from "../../room/testday";
import { Page } from "../../room/testroom";
import { readWanted, sellsOne } from "./rules-wanted";
import type { Wanted } from "./types";

type Hides = LiveCity["hides"];
const spotOf = (n: number) => ({
  ...{ colour: [n, n + 1, n + 2] as Rgb, x: 100 * n, y: -10 * n, area: `Area ${n}` },
});
/** A round in which cars are hidden: each at another spot, and it stays there until a test takes it away. */
function hunt(mode: "roam" | "quota" = "roam") {
  const day = new TestDay({ mode });
  const hidden = new Set<number>();
  let nr = 0;
  const hides = vi.fn<Hides>((k) => {
    hidden.add(k);
    return spotOf(++nr);
  });
  day.live.hides = hides;
  day.live.hidden = (k) => (hidden.has(k) ? ({} as Loose) : null);
  day.arrives();
  return { day, hides, hidden };
}
/** Somebody sells the ones with these numbers, or all of them, in the next step of the town. */
const sells = (day: TestDay, ...which: number[]) =>
  day.during(() => {
    const { dealers } = day.live.town.systems;
    for (const [k, { name }] of dealers.wanted.cars.entries()) {
      if (which.length === 0 || which.includes(k)) dealers.wanted = sellsOne(dealers.wanted, name);
    }
  });

describe("a new list", () => {
  test("for who roams free at once: one car for each, on every island in turns", () => {
    const { day, hides } = hunt();
    day.throws = (n) => Math.floor(n * 0.4);
    const events = day.goes();
    const { wanted } = day.head;
    expect(wanted.nr).toBe(1);
    // Two islands with streets, and never fewer than three cars.
    expect(hides.mock.calls.map(([k, name, island]) => [k, name, island])).toEqual(
      wanted.cars.map(({ name }, k) => [k, name, k % 2]),
    );
    expect(wanted.cars).toHaveLength(3);
    expect(new Set(wanted.cars.map((c) => c.name)).size).toBe(3);
    for (const [k, car] of wanted.cars.entries()) {
      expect(car).toEqual({ name: car.name, price: car.price, ...spotOf(k + 1), sold: false });
      expect(car.price).toBeGreaterThan(1000);
    }
    expect(about(events, "wanted").map((e) => e.wanted)).toEqual([wanted]);
    expect(day.live.town.systems.dealers.wanted).toBe(wanted);
    // The dice that hides a car is one from 0 to 1, in a million steps.
    day.sides.length = 0;
    expect(hides.mock.calls[0]?.[3]()).toBe(0.4);
    expect(day.sides).toEqual([1_000_000]);
    expect(about(day.goes(3), "wanted")).toEqual([]);
  });

  test("the first one does not wait for a minute, however early it is", () => {
    const { day } = hunt();
    day.live.time = 2;
    day.goes();
    expect(day.head.wanted.nr).toBe(1);
  });

  test("leaves out what cannot be hidden anywhere", () => {
    const { day, hides } = hunt();
    const plain = must(hides.getMockImplementation());
    hides.mockImplementation((k, ...more) => (k === 1 ? null : plain(k, ...more)));
    day.goes();
    expect(day.head.wanted.cars.map((c) => c.area)).toEqual(["Area 1", "Area 2"]);
  });

  test("comes a minute after the last one was sold, for who roams free", () => {
    const { day, hides } = hunt();
    day.goes();
    const first = day.head.wanted;
    // However long they needed for it: the minute begins when it is empty.
    day.waits(500);
    expect(day.head.wanted).toBe(first);
    sells(day);
    expect(about(day.goes(), "wanted").map((e) => e.wanted.cars.every((c) => c.sold))).toEqual([
      true,
    ]);
    day.waits(59);
    expect(day.head.wanted.nr).toBe(1);
    expect(hides).toHaveBeenCalledTimes(3);
    const events = day.waits(1);
    expect(day.head.wanted.nr).toBe(2);
    expect(day.head.wanted.cars.map((c) => c.sold)).toEqual([false, false, false]);
    expect(about(events, "wanted")).toHaveLength(1);
    // And that one has a minute of its own, also when all of it is gone at once.
    sells(day);
    day.goes();
    day.waits(59);
    expect(day.head.wanted.nr).toBe(2);
    day.waits(1);
    expect(day.head.wanted.nr).toBe(3);
  });

  test("comes at once after a load when all of them were sold already: nobody knows how long ago", () => {
    const { day } = hunt();
    day.goes();
    sells(day);
    day.goes();
    const wanted = readWanted(day.saved().head.wanted);
    expect([wanted.nr, wanted.cars.map((c) => c.sold)]).toEqual([1, [true, true, true]]);
    const { day: again } = hunt();
    again.head.wanted = wanted;
    expect(about(again.goes(), "wanted").map((e) => e.wanted.nr)).toEqual([2]);
    expect(again.head.wanted.cars.map((c) => c.sold)).toEqual([false, false, false]);
  });

  test("with days there is one for every day, sold or not, and never at night", () => {
    const { day, hides } = hunt("quota");
    // Nobody is in the city yet.
    day.says.clear();
    expect(about(day.goes(2), "wanted")).toEqual([]);
    expect([day.run.phase, day.head.wanted.nr]).toEqual(["wait", 0]);
    day.begins();
    const first = day.head.wanted;
    expect([first.nr, first.cars.length]).toEqual([1, 3]);
    sells(day);
    day.goes();
    expect(day.head.wanted.cars.every((c) => c.sold)).toBe(true);
    day.waits(300);
    expect(day.head.wanted.nr).toBe(1);
    day.ends();
    day.waits(300);
    expect([day.head.wanted.nr, hides.mock.calls.length]).toEqual([1, 3]);
    const events = day.wakes();
    expect(day.head.wanted.nr).toBe(2);
    expect(day.head.wanted.cars.map((c) => c.sold)).toEqual([false, false, false]);
    expect(about(events, "wanted").map((e) => e.wanted.nr)).toEqual([2]);
    // Another town, that buys the same.
    expect(day.live.town.systems.dealers.wanted).toBe(day.head.wanted);
  });
});

describe("one that was sold", () => {
  test("is crossed out for everybody at once", () => {
    const { day } = hunt();
    day.goes();
    sells(day, 1);
    const events = day.goes();
    expect(day.head.wanted.cars.map((c) => c.sold)).toEqual([false, true, false]);
    expect(about(events, "wanted").map((e) => e.wanted)).toEqual([day.head.wanted]);
  });
});

describe("a wreck", () => {
  test("is hidden somewhere else, one at a time, as the same model for the same price", () => {
    const { day, hides, hidden } = hunt();
    day.goes();
    const { cars } = day.head.wanted;
    day.goes();
    /** The dice of a tick in which nobody puts anything back. */
    const quiet = [...day.sides];
    hides.mockClear();
    hidden.delete(1);
    hidden.delete(2);
    day.throws = (n) => n - 1;
    const events = day.goes();
    expect(hides.mock.calls.map(([k, name, island]) => [k, name, island])).toEqual([
      [1, cars[1]?.name, 1],
    ]);
    // On which island: any with streets. And no other dice: who hides it throws those.
    expect(day.sides).toEqual([2, ...quiet]);
    expect(hides.mock.calls[0]?.[3]()).toBeCloseTo(1, 5);
    expect(day.head.wanted).toEqual({
      nr: 1,
      cars: [cars[0], { ...cars[1], ...spotOf(4) }, cars[2]],
    });
    expect(about(events, "wanted").map((e) => e.wanted)).toEqual([day.head.wanted]);
    day.goes();
    expect(hides.mock.calls.map(([k]) => k)).toEqual([1, 2]);
    expect(day.sides).toEqual([2, ...quiet]);
    expect(day.head.wanted.cars[2]).toEqual({ ...cars[2], ...spotOf(5) });
    day.goes();
    expect(day.sides).toEqual(quiet);
  });

  test("of one that was sold already nobody looks for", () => {
    const { day, hides, hidden } = hunt();
    day.goes();
    sells(day, 0);
    hides.mockClear();
    hidden.delete(0);
    day.goes(2);
    expect(day.head.wanted.cars[0]?.sold).toBe(true);
    expect(hides).not.toHaveBeenCalled();
  });

  test("without room for another one it looks again, and nobody hears of that", () => {
    const { day, hides, hidden } = hunt();
    day.goes();
    const before = day.head.wanted;
    hides.mockClear();
    hides.mockReturnValue(null);
    hidden.delete(0);
    expect(about(day.goes(2), "wanted")).toEqual([]);
    expect(hides).toHaveBeenCalledTimes(2);
    expect(day.head.wanted).toBe(before);
  });

  test("with days it is put back by day, and not at night", () => {
    const { day, hides, hidden } = hunt("quota");
    day.begins();
    hides.mockClear();
    hidden.delete(0);
    day.goes();
    expect(hides).toHaveBeenCalledTimes(1);
    day.ends();
    hidden.delete(0);
    hides.mockClear();
    day.goes(2);
    expect(hides).not.toHaveBeenCalled();
  });
});

test("a town hears what is wanted before its step, and whatever it says after it counts", () => {
  const { day } = hunt();
  day.goes();
  const saved: Wanted = { nr: 7, cars: day.head.wanted.cars };
  // As after a load: another head.
  day.head.wanted = saved;
  let heard: Wanted | null = null;
  const { town } = day.live;
  const step = town.step.bind(town);
  town.step = () => {
    heard = town.systems.dealers.wanted;
    step();
  };
  expect(about(day.goes(), "wanted")).toEqual([]);
  expect(heard).toBe(saved);
  expect(day.head.wanted).toBe(saved);
});

test("a page has the list and the better deal before whoever plays there is in the city, and each page its own", () => {
  const { day } = hunt("quota");
  day.begins();
  const { city } = day.live;
  const [early, other] = ["ann", "bo"].map((id) => new Page(id, city)) as [Page, Page];
  expect([
    early.world,
    early.mirror.systems.dealers.wanted.nr,
    early.mirror.systems.dealers.better,
  ]).toEqual([...[null, 0, 0]]);
  Object.assign(day.run.ups, { cars: 2 });
  tellsPage(early.mirror, day.head, "ann");
  const first = day.head.wanted;
  // One of them is sold. Only the other page hears of that.
  sells(day, 0);
  day.goes();
  day.run.ups = { ...day.run.ups, cars: 3 };
  tellsPage(other.mirror, day.head, "bo");
  const knows = ({ mirror: { systems } }: Page) => [systems.dealers.wanted, systems.dealers.better];
  expect(knows(early)).toEqual([first, 2]);
  expect(knows(other)).toEqual([day.head.wanted, 3]);
  expect(day.head.wanted.cars.map((c) => c.sold)).toEqual([true, false, false]);
  // The one on the map is not the list of the rules itself: what is sold there stays with that page.
  const { dealers } = early.mirror.systems;
  dealers.wanted = sellsOne(dealers.wanted, must(first.cars[1]).name);
  expect([first, day.head.wanted].map((list) => list.cars[1]?.sold)).toEqual([false, false]);
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
