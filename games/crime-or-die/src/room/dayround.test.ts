/**
 * A day in a round, tick by tick: what the town hears before its step, who counts, the bank and the shop of the safehouse, how a day ends,
 * and how the next one begins in the same city or in another one. The rules of a run: `run.test.ts`. With a real city: `quota.test.ts`.
 */
import { GameError } from "@games/game";
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { NOTHING_WANTED } from "../features/dealers/rules-wanted";
import { todayOf } from "../features/jobs/round";
import { testCity } from "../level/testcity";
import { STOCK } from "../play/garage";
import { quotaOf } from "../play/quota";
import { DAYS, HEIRS } from "../play/systems";
import { noOwn, noShared } from "../play/upgrades";
import { seedOf } from "./cities";
import { hourAt, TICK } from "./clock";
import { about, DULL, HOMES, kindsOf, TestDay, twoHomes } from "./testday";
import { NEUTRAL, readSeats, type TownEvent } from "./wire";

const quota = (more = {}) => new TestDay({ mode: "quota", ...more });
/** A safehouse to be in, though this city has none: a test says who is inside, and who stands on NEXT DAY. */
function housed(day: TestDay) {
  const [inside, atGo] = [new Set(day.seats), new Set<string>()];
  Object.defineProperty(day.live, "hasDens", { value: true, configurable: true });
  day.live.isInDen = (id) => inside.has(id);
  day.live.isAtGo = (id) => atGo.has(id);
  return { inside, atGo };
}

describe("the first tick", () => {
  test("the clock begins, everybody comes in, and hears which city it is", () => {
    const day = new TestDay();
    day.live.time = -1;
    day.head.start = 1234;
    const events = day.goes();
    const { live, head } = day;
    expect(live.time).toBeCloseTo(1234 + TICK, 9);
    expect([...live.guests.keys()]).toEqual(["ann", "bo"]);
    expect(head).toMatchObject({ code: live.city.code, start: 1234, since: 1, dice: null });
    expect(head.map).toContain("seed=h");
    expect(head.home).toEqual(live.home);
    // Not the one of the city: that is another spot tomorrow.
    expect(head.home).not.toBe(live.home);
    const { map, code, start, since, home, dice } = head;
    expect(events[0]).toEqual({ k: "city", map, code, start, since, home, dice });
    expect(about(day.goes(3), "city")).toEqual([]);
  });

  test("a round that goes on has its own clock", () => {
    const day = new TestDay();
    day.live.time = 777;
    day.goes();
    expect(day.live.time).toBeCloseTo(777 + TICK, 9);
    expect(day.head.start).toBeCloseTo(777, 9);
    const zero = new TestDay();
    zero.live.time = 0;
    zero.head.start = 1234;
    zero.goes();
    expect(zero.live.time).toBeCloseTo(TICK, 9);
  });

  test("with Random the seed is known once the city is there", () => {
    const day = new TestDay({ random: true });
    expect(day.head.dice).toEqual({ seed: "", nr: 1 });
    day.live.settings = { ...day.live.settings, seed: "a seed that is much longer than fits" };
    day.goes();
    expect(day.head.dice).toEqual({ seed: "a seed that is much long", nr: 1 });
    // One of a save stays what it was.
    const again = new TestDay({ random: true });
    again.head.dice = { seed: "dusk-1", nr: 1 };
    again.goes();
    expect(again.head.dice).toEqual({ seed: "dusk-1", nr: 1 });
  });

  test("what everybody has with them, and whether they still have to say where they come in", () => {
    const [free, two, days_] = [new TestDay(), new TestDay({}, twoHomes()), quota()];
    for (const day of [free, two, days_]) day.goes();
    const has = (day: TestDay) => [day.guest("bo").money, day.guest("bo").asks];
    expect([has(free), has(two), has(days_)]).toEqual([
      [250, false],
      [250, true],
      [0, false],
    ]);
  });

  test("what was gone in a save already nobody hears again", () => {
    const day = new TestDay();
    day.live.log.push(["thing:1", 1, 2]);
    expect(about(day.goes(), "took")).toEqual([]);
    day.live.log.push(["thing:2", 1.26, -2.04]);
    expect(about(day.goes(), "took")).toEqual([
      { k: "took", at: 1, keys: ["thing:2", "1.3", "-2"] },
    ]);
    expect(about(day.goes(), "took")).toEqual([]);
  });

  test("another shirt goes to everybody and into the head", () => {
    const day = new TestDay();
    day.goes();
    const looks = { top: [1, 2, 3], hair: null, legs: [4, 5, 6] } as const;
    day.live.dressed?.("bo", looks as never);
    day.live.dressed?.("ghost", looks as never);
    expect(day.head.players.bo).toEqual({ name: "Player bo", money: 250, ...looks });
    expect(about(day.goes(), "who")).toEqual([
      { k: "who", id: "bo", p: { name: "Player bo", ...looks } },
    ]);
  });
});

describe("what the town hears before its step", () => {
  /** What a function that looks at the town sees at the beginning of its step. */
  function atStep<T>(day: TestDay, looks: () => T): T {
    let seen: T | undefined;
    day.during(() => {
      seen = looks();
    });
    day.goes();
    return seen as T;
  }

  test("the rules of the world", () => {
    const more = { friendly: false, ammo: "low", breaks: "nothing", police: "high" } as const;
    const day = new TestDay(more);
    day.goes();
    const { live } = day;
    const { town } = live;
    expect([town.friendlyFire, town.carry, town.breaks, live.police]).toEqual([
      ...[false, "low", "nothing", "high"],
    ]);
    Object.assign(day.head, { friendly: true, ammo: "high", breaks: "walls", police: "off" });
    const seen = atStep(day, () => [town.friendlyFire, town.carry, town.breaks]);
    expect(seen).toEqual([true, "high", "walls"]);
    expect([live.police, live.mood]).toEqual(["off", day.head]);
  });

  test("the day, for every system that wants to know it", () => {
    const heard: unknown[] = [];
    const spy = vi.fn((_town: unknown, today: unknown) => heard.push(today));
    const list = DAYS as unknown as unknown[];
    list.push(spy);
    try {
      const day = quota();
      day.goes();
      // Nobody arrived yet, so it did not begin. There can be more in a day than what stands here.
      expect(heard).toMatchObject([{ asks: day.run.quota, isOn: false }]);
      expect(spy.mock.calls[0]?.[0]).toBe(day.live.town);
      day.begins();
      expect(heard.at(-1)).toMatchObject({ asks: 6250, isOn: true });
      day.ends();
      day.goes();
      expect(heard.at(-1)).toMatchObject({ asks: 6250, isOn: false });
      heard.length = 0;
      const free = new TestDay();
      free.goes(2);
      // In the first tick nobody is in the city yet, and then what a first day asks is for one.
      expect(heard).toMatchObject([
        { asks: 5000, isOn: true },
        { asks: 6250, isOn: true },
      ]);
    } finally {
      list.pop();
    }
  });

  test("the jobs of today, for this city", () => {
    const day = quota();
    day.begins();
    expect(day.live.town.systems.jobs.cards).toEqual(todayOf(day.live.city, day.head));
    day.run.day = 5;
    day.goes();
    expect(day.live.town.systems.jobs.cards?.day).toBe(5);
  });

  test("what the casinos may lose, and luck of its own for every town", () => {
    const day = quota({ difficulty: "hard" });
    day.throws = (n) => n - 5;
    day.goes();
    const { casinos } = day.live.town.systems;
    expect(day.sides[0]).toBe(0x7ffffffe);
    expect(casinos.secret).toBe(0x7ffffffe - 4);
    expect(casinos.stakes).toEqual({ all: 6250, each: 5000, free: false });
    day.begins();
    Object.assign(day.run, { day: 3, quota: 9999 });
    day.goes();
    const { casinos: now } = day.live.town.systems;
    const each = quotaOf(3, 1, day.run.rules);
    expect(now.stakes).toEqual({ all: 9999, each, free: false });
    // It is thrown once.
    now.secret = 42;
    day.goes(2);
    expect(now.secret).toBe(42);
    const free = new TestDay();
    free.goes();
    expect(free.live.town.systems.casinos.stakes.free).toBe(true);
  });

  test("that luck is there in the very first step", () => {
    const day = new TestDay();
    const { casinos } = day.live.town.systems;
    expect(casinos.secret).toBe(0);
    day.throws = () => 41;
    expect(atStep(day, () => casinos.secret)).toBe(42);
  });

  test("nothing of who has no news, or of a device that is still in the city of yesterday", () => {
    const day = new TestDay();
    const step = vi.spyOn(day.live, "step");
    const controls = () => step.mock.calls.at(-1)?.[0].map((i) => [i.id, i.controls !== null]);
    day.arrives();
    day.says.delete("bo");
    day.goes();
    expect(controls()).toEqual([
      ["ann", true],
      ["bo", false],
    ]);
    day.says.set("bo", NEUTRAL);
    day.goes();
    expect(controls()?.[1]).toEqual(["bo", true]);
    day.head.dice = { seed: "h", nr: 2 };
    day.goes();
    expect(controls()).toEqual([
      ["ann", false],
      ["bo", false],
    ]);
    day.says.set("bo", { ...NEUTRAL, city: 2 });
    day.goes();
    expect(controls()?.[1]).toEqual(["bo", true]);
  });
});

test("after its step: their money is in the head, and where everybody is goes to all", () => {
  const day = new TestDay();
  day.arrives();
  day.goes();
  day.during(() => {
    day.guest("bo").money = 77;
    day.live.log.push(["thing:7", 1, 2]);
  });
  day.live.town.events.push({ k: "left", id: "nobody" });
  const events = day.goes();
  expect([day.head.players.ann?.money, day.head.players.bo?.money]).toEqual([250, 77]);
  // First what is gone, and then what happened.
  expect(kindsOf(events)).toEqual(["took", "left"]);
  expect(events[1]).toEqual({ k: "left", id: "nobody" });
  expect(day.live.town.events).toEqual([]);
  expect(day.live.seats).toEqual(["ann", "bo"]);
  expect(readSeats(day.scratch.seats).map((s) => s && [Math.round(s.x), s.y])).toEqual([
    [0, 0],
    [2, 0],
  ]);
});

test("after that the cars of the team throw first, then the ones that are wanted, then the lists of everybody", () => {
  const day = new TestDay();
  day.arrives();
  day.goes(2);
  // In every third tick somebody can get a list. A new one of wanted cars comes at once when there never was one.
  day.head.wanted = NOTHING_WANTED;
  day.guest("bo").money = 9000;
  day.live.deals.push({ by: "bo", place: 0, deal: { what: "buy", stock: 0 } });
  const asked: string[] = [];
  day.live.sendsOut = () => {
    asked.push("garage");
  };
  day.live.hides = () => {
    asked.push("wanted");
    return null;
  };
  day.live.aims.list = (_v, nr) => {
    asked.push("hits");
    return { nr, hits: [DULL] };
  };
  const events = day.goes();
  expect(asked).toEqual(["garage", "wanted", "wanted", "wanted", "hits"]);
  expect(day.sides[0]).toBe(vehicleOf(STOCK[0]?.name ?? "").colours.length);
  expect(kindsOf(about(events, "garage", "wanted", "hits"))).toEqual(["garage", "wanted", "hits"]);
});

describe("the bank and the shop of the safehouse", () => {
  test("a teller takes all of it once, and everybody hears who brought it", () => {
    const day = quota();
    day.begins();
    const bo = day.guest("bo");
    bo.money = 1500;
    day.live.tellers.push("bo", "bo", "ghost");
    const events = day.goes();
    expect([bo.money, day.run.banked, day.run.wallet, day.run.total]).toEqual([
      0, 1500, 1500, 1500,
    ]);
    expect(about(events, "banked", "run")).toEqual([
      { k: "banked", by: "bo", much: 1500 },
      { k: "run", run: day.head.run },
    ]);
    expect(day.live.tellers).toEqual([]);
    expect(about(day.goes(), "banked", "run")).toEqual([]);
  });

  test("what somebody bought there is paid by the team", () => {
    const day = quota();
    day.begins();
    day.run.wallet = 1000;
    day.live.bought.push(300, 200);
    expect(kindsOf(about(day.goes(), "run"))).toEqual(["run"]);
    expect([day.run.wallet, day.live.bought]).toEqual([500, []]);
    day.live.bought.push(1);
    expect(kindsOf(about(day.goes(), "run"))).toEqual(["run"]);
    expect(day.run.wallet).toBe(499);
  });

  test("an upgrade: only the next step of it, for who is there, with the money that is there", () => {
    const day = quota();
    day.begins();
    day.run.wallet = 3000;
    day.live.wishes.push(
      { by: "ghost", id: "vest", step: 1 },
      { by: "bo", id: "vest", step: 2 },
      { by: "bo", id: "vest", step: 1 },
      { by: "ann", id: "cars", step: 1 },
      { by: "bo", id: "body", step: 1 },
    );
    const events = day.goes();
    expect(day.guest("bo").ups).toEqual({ ...noOwn(), vest: 1 });
    expect(day.run.ups).toEqual({ ...noShared(), cars: 1 });
    expect([day.run.wallet, day.live.wishes]).toEqual([500, []]);
    expect(about(events, "run")).toHaveLength(1);
    expect(day.live.town.shared).toBe(day.run.ups);
    day.live.wishes.push({ by: "bo", id: "vest", step: 1 });
    expect(about(day.goes(), "run")).toEqual([]);
  });

  test("in one tick first the upgrades, then the bank, and then what was bought", () => {
    const day = quota();
    day.begins();
    const bo = day.guest("bo");
    bo.money = 1500;
    day.live.tellers.push("bo");
    day.live.wishes.push({ by: "bo", id: "vest", step: 1 });
    day.live.bought.push(300);
    day.goes();
    // There was nothing yet for the vest, and there was for what they bought.
    expect([bo.ups.vest, day.run.wallet, day.run.banked]).toEqual([0, 1200, 1500]);
  });

  test("who roams free pays for one alone, and there is no bank", () => {
    const day = new TestDay();
    day.goes();
    const bo = day.guest("bo");
    bo.money = 1200;
    day.live.wishes.push({ by: "bo", id: "vest", step: 1 });
    day.live.tellers.push("bo");
    day.live.bought.push(100);
    expect(about(day.goes(), "run", "banked")).toEqual([]);
    expect([bo.money, bo.ups.vest, day.live.town.shared]).toEqual([200, 1, null]);
    expect([day.live.tellers, day.live.bought]).toEqual([[], []]);
  });
});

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

describe("who counts", () => {
  test("whoever has no connection has no say, and their heat does count", () => {
    const day = quota();
    day.begins();
    day.away.add("bo");
    day.guest("bo").law.heat = 3;
    day.goes();
    expect(day.run.heats).toEqual([3]);
    Object.assign(day.run, { banked: 9000 });
    day.asks("ann", { type: "ready", on: true });
    day.goes();
    expect(day.run.phase).toBe("night");
    const rows = day.run.report?.rows.map(({ id, name }) => [id, name]);
    expect(rows).toEqual([
      ["ann", "Player ann"],
      ["bo", "Player bo"],
    ]);
  });

  test("the day does not begin before everybody is in the city", () => {
    const day = quota();
    day.arrives();
    day.says.delete("bo");
    day.goes();
    expect(day.run.phase).toBe("wait");
    day.arrives();
    day.goes();
    expect(day.run.phase).toBe("day");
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
