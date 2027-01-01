/**
 * A day in a round, tick by tick: what the town hears before and after its step, who counts, and the bank and the shop of the safehouse. How a
 * day begins and ends, and the night in the same city or in another one: `dayround-night.test.ts`. The rules of a run: `run.test.ts`. With a
 * real city: `quota.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { NOTHING_WANTED } from "../features/dealers/rules-wanted";
import { todayOf } from "../features/jobs/round";
import { STOCK } from "../play/garage";
import { quotaOf } from "../play/quota";
import { DAYS } from "../play/systems";
import { noOwn, noShared } from "../play/upgrades";
import { TICK } from "./clock";
import { about, DULL, kindsOf, TestDay, twoHomes } from "./testday";
import { NEUTRAL, readSeats } from "./wire";


const quota = (more = {}) => new TestDay({ mode: "quota", ...more });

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
