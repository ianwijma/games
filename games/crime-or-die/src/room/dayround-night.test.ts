/** How a day in a round begins and ends, tick by tick, and the night after it, in the same city or in another one. See `dayround.test.ts`. */
import { GameError } from "@games/game";
import { describe, expect, test, vi } from "vitest";
import { testCity } from "../level/testcity";
import { HEIRS } from "../play/systems";
import { seedOf } from "./cities";
import { hourAt, TICK } from "./clock";
import { about, HOMES, kindsOf, TestDay, twoHomes } from "./testday";
import type { TownEvent } from "./wire";


const quota = (more = {}) => new TestDay({ mode: "quota", ...more });
/** A safehouse to be in, though this city has none: a test says who is inside, and who stands on NEXT DAY. */
function housed(day: TestDay) {
  const [inside, atGo] = [new Set(day.seats), new Set<string>()];
  Object.defineProperty(day.live, "hasDens", { value: true, configurable: true });
  day.live.isInDen = (id) => inside.has(id);
  day.live.isAtGo = (id) => atGo.has(id);
  return { inside, atGo };
}

describe("a day begins", () => {
  test("in the morning, in a city that is whole again", () => {
    const day = quota();
    day.arrives();
    const old = day.live.town;
    day.live.town.stands.take("thing:1", 1, 2);
    const events = day.goes();
    expect(day.run).toMatchObject({ phase: "day", day: 1, quota: 6250, place: 0 });
    expect(day.live.town).not.toBe(old);
    expect(day.live.log.filter(([name]) => name === "thing:1")).toEqual([]);
    const { settings, time } = day.live;
    expect(hourAt(settings, time, day.head.later)).toBeCloseTo(8, 6);
    // Which city it is again, because its first tick is another one now. Then the cars, the hour, and the day itself.
    expect(kindsOf(about(events, "city", "garage", "mood", "run"))).toEqual([
      ...["city", "city", "garage", "mood", "run"],
    ]);
    expect(day.head.since).toBe(day.ticks);
    const { later, sky } = day.head;
    expect(about(events, "mood")).toEqual([{ k: "mood", later, sky }]);
    // As late as it is then stays that way: the clock runs.
    expect(about(day.goes(5), "mood", "run", "city")).toEqual([]);
  });

  test("in the morning, however late it was: the clock goes ahead, less than a day, and never back", () => {
    for (const hour of [0.2, 3, 7, 8.05, 9, 23.5]) {
      const day = quota();
      day.arrives();
      const { settings } = day.live;
      const from = Number(settings["time-of-day"]);
      // An hour is a minute here.
      day.live.time = ((hour - from + 24) % 24) * 60 - TICK + 24 * 60;
      expect(about(day.goes(), "mood"), `${hour}`).toHaveLength(1);
      const { later } = day.head;
      expect(later, `${hour}`).toBeCloseTo((8 - hour + 24) % 24, 6);
      expect(hourAt(settings, day.live.time, later), `${hour}`).toBeCloseTo(8, 6);
    }
  });

  test("inside of a safehouse it is eight o'clock too, also when it was almost that late", () => {
    const day = quota();
    housed(day);
    day.arrives();
    const from = Number(day.live.settings["time-of-day"]);
    day.live.time = ((8.05 - from + 24) % 24) * 60 - TICK + 24 * 60;
    expect(about(day.goes(), "mood")).toHaveLength(1);
    expect(hourAt(day.live.settings, day.live.time, day.head.later)).toBeCloseTo(8, 6);
  });

  test("the clock of the city began before it, by all ticks that there were", () => {
    const day = quota();
    day.says.clear();
    day.goes(50);
    const began = day.head.start;
    day.arrives();
    day.goes();
    expect(day.run.phase).toBe("day");
    // So a page still knows how late it is by the number of a tick. It is one tick more than in the first one: there everybody hears it
    // before the step of the town, and here after it.
    expect(day.head.start).toBeCloseTo(day.live.time - 50 * TICK, 6);
    expect(day.head.start).toBeCloseTo(began + TICK, 6);
  });

  test("as long as they wait for it, nothing happens to the clock", () => {
    const day = quota();
    day.says.clear();
    expect(about(day.goes(3), "mood")).toEqual([]);
    expect(day.head.later).toBe(0);
  });

  test("at the safehouse that most of them want", () => {
    const day = new TestDay({ mode: "quota" }, twoHomes());
    day.arrives();
    const first = day.goes();
    expect([day.run.phase, about(first, "run").length]).toEqual(["wait", 1]);
    expect(about(day.asks("bo", { type: "pick", place: 1 }), "run")[0]?.run).toBe(day.head.run);
    day.asks("ann", { type: "pick", place: 1 });
    day.goes();
    expect(day.run.phase).toBe("wait");
    const [, home] = HOMES;
    const far = () => Math.hypot(day.live.home.x - home.x, day.live.home.y - home.y);
    const before = far();
    day.waits(2);
    expect(day.run).toMatchObject({ phase: "day", place: 1 });
    expect(day.live.place).toBe(1);
    // The city is small: where nobody picked anything is only a few metres further from it.
    expect(far()).toBeLessThan(before - 1);
    expect(day.head.home).toEqual(day.live.home);
    expect(day.live.town.systems.finds.home).toEqual(day.live.home);
  });

  test("and after a load at the one of that day, so no gun lies close to there either", () => {
    const { live } = new TestDay({ mode: "quota" }, twoHomes());
    const { home } = live;
    live.begins(1);
    expect(live.home).not.toEqual(home);
    expect(live.town.systems.finds.home).toEqual(live.home);
  });

  test("as many votes for two: that of the owner counts", () => {
    const day = new TestDay({ mode: "quota" }, twoHomes());
    day.arrives();
    day.goes();
    day.asks("bo", { type: "pick", place: 0 });
    day.asks("ann", { type: "pick", place: 1 });
    day.goes();
    day.waits(2);
    expect(day.run.place).toBe(1);
  });

  test("its clock waits until somebody goes out of the safehouse, and it stays early for as long", () => {
    const day = quota();
    const { inside } = housed(day);
    day.arrives();
    day.goes();
    expect(day.run).toMatchObject({ phase: "day", until: 0 });
    const hour = () => hourAt(day.live.settings, day.live.time, day.head.later);
    expect(hour()).toBeCloseTo(8, 6);
    // An hour is a minute here. More than a tenth of an hour late it is put back, and a bit less is left alone.
    const early = day.waits(5.9);
    expect(about(early, "mood")).toEqual([]);
    expect(hour()).toBeGreaterThan(8.09);
    const late = day.waits(0.2);
    expect(about(late, "mood")).toHaveLength(1);
    expect(hour()).toBeCloseTo(8, 6);
    day.goes(40);
    inside.delete("bo");
    day.goes(7);
    expect(day.run.until).toBe(0);
    const events = day.goes();
    // The morning begins at that moment for everybody.
    expect(day.run.until).toBeCloseTo(day.live.time + 15 * 60, 6);
    expect(hour()).toBeCloseTo(8, 6);
    expect(kindsOf(about(events, "mood", "run"))).toEqual(["mood", "run"]);
    expect(about(day.goes(3), "mood", "run")).toEqual([]);
  });

  test("the next morning everybody has to go out again", () => {
    const day = quota();
    const { inside, atGo } = housed(day);
    day.arrives();
    day.goes(40);
    inside.clear();
    day.goes(10);
    expect(day.run.until).toBeGreaterThan(0);
    Object.assign(day.run, { banked: 9000 });
    for (const id of day.seats) day.asks(id, { type: "ready", on: true });
    day.goes();
    expect(day.run.phase).toBe("night");
    for (const id of day.seats) inside.add(id).size && atGo.add(id);
    day.goes();
    day.waits(4);
    day.goes();
    expect(day.run).toMatchObject({ phase: "day", day: 2, until: 0 });
    day.goes(20);
    expect(day.run.until).toBe(0);
    // Their page can say for a moment where they stood before. Nobody saw them inside this morning, so that takes ten seconds.
    const other = quota();
    const at = housed(other);
    other.arrives();
    other.goes(40);
    at.inside.clear();
    other.goes(10);
    other.run.banked = 9000;
    for (const id of other.seats) other.asks(id, { type: "ready", on: true });
    other.goes();
    for (const id of other.seats) at.atGo.add(id);
    other.goes();
    other.waits(4);
    other.goes(30);
    expect(other.run).toMatchObject({ phase: "day", day: 2, until: 0 });
  });
});

describe("a day ends", () => {
  test("nobody is after anybody any more, and what they had on them is gone", () => {
    const day = quota();
    day.begins();
    const rests = vi.spyOn(day.live, "rests");
    day.guest("bo").money = 90;
    const events = day.ends();
    expect(rests).toHaveBeenCalledTimes(1);
    expect(day.run.report?.rows.map((r) => r.lost)).toEqual([0, 90]);
    expect(kindsOf(about(events, "garage", "run"))).toEqual(["garage", "run"]);
    day.goes(3);
    expect(rests).toHaveBeenCalledTimes(1);
  });

  test("without the quota that is the end: there is no evening, and nothing comes in for one", () => {
    const day = quota();
    day.begins();
    const rests = vi.spyOn(day.live, "rests");
    expect(kindsOf(about(day.goes(3), "garage", "run"))).toEqual([]);
    const { garage } = day.head;
    day.run.until = day.live.time;
    const events = day.goes();
    expect([day.run.phase, day.run.day]).toEqual(["over", 1]);
    expect(kindsOf(about(events, "garage", "run"))).toEqual(["run"]);
    expect(about(day.goes(3), "garage", "run", "mood")).toEqual([]);
    expect(rests).not.toHaveBeenCalled();
    expect(day.head.garage).toBe(garage);
  });

  test("by standing on NEXT DAY for three seconds, once the quota is there", () => {
    const day = quota();
    const { atGo } = housed(day);
    day.arrives();
    day.goes();
    Object.assign(day.run, { until: day.live.time + 900, since: day.live.time });
    atGo.add("ann");
    day.goes();
    day.waits(9);
    // Before that it means nothing, and the seconds do not count.
    expect(day.run.yes).toEqual([]);
    day.run.banked = 9000;
    day.goes();
    day.waits(2.9);
    expect(day.run.yes).toEqual([]);
    const yes = day.waits(0.1);
    expect(day.run.yes).toEqual(["ann"]);
    expect(about(yes, "run")).toHaveLength(1);
    expect(about(day.goes(), "run")).toEqual([]);
    atGo.delete("ann");
    expect(about(day.goes(), "run")).toHaveLength(1);
    expect(day.run.yes).toEqual([]);
    // Whoever has no connection does not stand anywhere, and there is no news about them all the time.
    atGo.add("bo");
    day.away.add("bo");
    day.goes();
    expect(about([...day.waits(5), ...day.goes(3)], "run")).toEqual([]);
    expect(day.run.yes).toEqual([]);
  });

  test("the seconds that somebody stood there yesterday do not count today", () => {
    const day = quota();
    const { inside, atGo } = housed(day);
    day.arrives();
    day.goes();
    const runs = () => {
      const { time } = day.live;
      Object.assign(day.run, { until: time + 900, since: time, banked: 9000 });
    };
    runs();
    atGo.add("ann");
    day.goes();
    // Before those are over, both say it on the phone.
    for (const id of day.seats) day.asks(id, { type: "ready", on: true });
    day.goes();
    expect(day.run.phase).toBe("night");
    atGo.add("bo");
    day.goes();
    day.waits(4);
    day.goes();
    expect([day.run.phase, day.run.day, inside.size]).toEqual(["day", 2, 2]);
    runs();
    atGo.delete("bo");
    day.goes(2);
    expect(day.run.yes).toEqual([]);
    day.waits(3);
    expect(day.run.yes).toEqual(["ann"]);
  });

  test("who said it on the phone does not say it again by standing there", () => {
    const day = quota();
    const { atGo } = housed(day);
    day.arrives();
    day.goes();
    Object.assign(day.run, { until: day.live.time + 900, since: day.live.time, banked: 9000 });
    day.asks("bo", { type: "ready", on: true });
    atGo.add("bo");
    day.goes();
    expect(about(day.waits(4), "run")).toEqual([]);
    expect(day.run.yes).toEqual(["bo"]);
  });

  test("while the clock waits for the first one, standing there means nothing", () => {
    const day = quota();
    const { atGo } = housed(day);
    day.arrives();
    day.goes();
    day.run.banked = 9000;
    atGo.add("ann");
    day.goes();
    day.waits(5);
    expect([day.run.phase, day.run.until, day.run.yes]).toEqual(["day", 0, []]);
  });
});

describe("a night", () => {
  test("whoever stands at the spot is ready, and whoever walks away is not", () => {
    const day = quota();
    const { atGo } = housed(day);
    day.arrives();
    day.goes();
    Object.assign(day.run, { until: day.live.time + 900, since: day.live.time });
    day.ends();
    atGo.add("ann");
    expect(about(day.goes(), "run")).toHaveLength(1);
    expect(day.run.yes).toEqual(["ann"]);
    expect(about(day.goes(), "run")).toEqual([]);
    atGo.clear();
    day.goes();
    expect(day.run.yes).toEqual([]);
    atGo.add("bo");
    day.away.add("bo");
    expect(about(day.goes(3), "run", "mood")).toEqual([]);
    expect(day.run.yes).toEqual([]);
    // Saying so is not enough.
    expect(() => day.asks("ann", { type: "ready", on: true })).toThrow(new GameError("Not now"));
  });

  test("the owner goes on after a minute without who is not ready", () => {
    const day = quota();
    housed(day);
    day.arrives();
    day.goes();
    Object.assign(day.run, { until: day.live.time + 900, since: day.live.time });
    day.ends();
    expect(() => day.asks("ann", { type: "go" })).toThrow(new GameError("Not yet"));
    day.waits(60);
    expect(() => day.asks("bo", { type: "go" })).toThrow(
      new GameError("Only the owner can change this"),
    );
    expect(day.asks("ann", { type: "go" })).toEqual([]);
    expect(day.run.day).toBe(1);
    day.goes();
    expect(day.run).toMatchObject({ day: 2, phase: "wait" });
    expect(day.scratch.forced).toBe(false);
  });

  test("the next day in the same city: what is gone is back, and the buyers know what they bought", () => {
    const day = quota();
    day.begins();
    const { live } = day;
    const { code } = live.city;
    const old = live.town;
    for (let k = 0; k < 30; k++) old.stands.take(`thing:${k}`, 1, 2);
    old.systems.dealers.sold.set("merrow", 3);
    day.goes();
    day.ends();
    let events: TownEvent[] = [];
    const heirs = inherits(() => {
      events = day.wakes();
    });
    expect([day.run.day, live.city.code]).toEqual([2, code]);
    expect(live.town).not.toBe(old);
    expect(heirs).toEqual([[live.town, old]]);
    // And they want a bit more of it again.
    expect([...live.town.systems.dealers.sold]).toEqual([["merrow", 2]]);
    const [city] = about(events, "city");
    expect(city).toMatchObject({ code, dice: null });
    goneSince(day, events);
  });
});

/** Who takes something along to a new town, and from which one, while this happens. */
function inherits(does: () => void): unknown[][] {
  const heard: unknown[][] = [];
  const list = HEIRS as unknown as unknown[];
  list.push((town: unknown, old: unknown) => heard.push([town, old]));
  try {
    does();
  } finally {
    list.pop();
  }
  return heard;
}
/** From a new town on everybody hears of all that is gone in it, and from the first one on: the count began again. */
function goneSince(day: TestDay, events: readonly TownEvent[]) {
  day.live.town.stands.take("thing:9", 1, 2);
  const all = [...events, ...day.goes()];
  const told = about(all.slice(kindsOf(all).lastIndexOf("city")), "took");
  let at = 0;
  for (const one of told) {
    expect(one.at).toBe(at);
    at += one.keys.length / 3;
  }
  const names = told.flatMap(({ keys }) => keys.filter((_, i) => i % 3 === 0));
  expect(names).toContain("thing:9");
  expect(names).toEqual(day.live.log.map(([name]) => name));
}

describe("with Random, another city after a night", () => {
  /** The next city is made in four parts, and it is the other small one. */
  function travels(more = {}) {
    const day = quota({ random: true, ...more });
    day.begins();
    const made = twoHomes();
    const parts = (function* () {
      for (let k = 0; k < 3; k++) yield undefined;
      return made;
    })();
    return { day, made, parts };
  }

  test("it is made while they look at the report, and nobody is ready before that", () => {
    const { day, made, parts } = travels();
    const { live, scratch, head } = day;
    expect(head.dice).toEqual({ seed: "h", nr: 1 });
    day.ends();
    expect(scratch.next).toBeNull();
    const { code } = live.city;
    const settings = { ...live.settings, seed: seedOf({ seed: "h", nr: 2 }) };
    // The real map maker began. From here on the one of the test does it.
    day.goes();
    expect(scratch.next?.settings).toEqual(settings);
    scratch.next = { settings, parts };
    for (let k = 0; k < 30; k++) live.log.push([`thing:${k}`, 1, 2]);
    live.town.systems.dealers.sold.set("merrow", 3);
    // However long the owner waited already, they cannot go on without that city.
    const { since } = day.run;
    day.run.since = live.time - 100;
    expect(() => day.asks("ann", { type: "go" })).toThrow(new GameError("Not yet"));
    day.run.since = since;
    // Whoever stands at the spot already is not ready either.
    const { atGo } = housed(day);
    atGo.add("ann");
    expect(about(day.goes(3), "city", "run")).toEqual([]);
    expect([live.city.code, day.run.yes]).toEqual([code, []]);
    atGo.clear();
    for (const name of ["hasDens", "isInDen", "isAtGo"]) Reflect.deleteProperty(live, name);
    expect(() => day.asks("ann", { type: "ready", on: true })).toThrow(new GameError("Not now"));
    day.run.place = 1;
    const old = live.town;
    let events: TownEvent[] = [];
    const heirs = inherits(() => {
      events = day.goes();
    });
    expect(heirs).toEqual([[live.town, old]]);
    expect(live.city.code).toBe(made.code);
    expect(live.settings).toBe(settings);
    expect(head.dice).toEqual({ seed: "h", nr: 2 });
    expect([day.run.place, live.place, scratch.next]).toEqual([0, -1, null]);
    expect(live.log.map(([name]) => name)).not.toContain("thing:3");
    goneSince(day, events);
    // They never sold anything there.
    expect(live.town.systems.dealers.sold.size).toBe(0);
    const [city] = about(events, "city");
    expect(city).toMatchObject({
      code: made.code,
      dice: { seed: "h", nr: 2 },
      since: day.ticks - 1,
    });
    expect(head.map).toContain(settings.seed);
    // It is there now, so it is not made again.
    day.goes(3);
    expect(scratch.next).toBeNull();
    expect(day.asks("ann", { type: "ready", on: true })).toHaveLength(1);
  });

  test("the town of it heard everything before its first step", () => {
    const { day, made, parts } = travels({ friendly: false, ammo: "low", breaks: "nothing" });
    day.ends();
    const { live, head } = day;
    const settings = { ...live.settings, seed: seedOf({ seed: "h", nr: 2 }) };
    day.scratch.next = { settings, parts };
    day.goes(3);
    const old = live.town;
    const step = live.step.bind(live);
    let heard: unknown[] = [];
    live.step = (inputs) => {
      const { town, city } = live;
      const { friendlyFire, carry, breaks, garage } = town;
      const { casinos } = town.systems;
      heard = [city.code, friendlyFire, carry, breaks, garage?.places, casinos.secret > 0];
      step(inputs);
    };
    const { garage } = head;
    day.goes();
    expect(live.town).not.toBe(old);
    expect(heard).toEqual([made.code, false, "low", "nothing", garage, true]);
  });

  test("by day, and in a world with one city, nobody goes anywhere", () => {
    const { day } = travels();
    day.goes(3);
    expect(day.scratch.next).toBeNull();
    const one = quota();
    one.begins();
    one.ends();
    one.goes(3);
    expect(one.scratch.next).toBeNull();
    expect(one.live.city.code).toBe(testCity().code);
  });
});
