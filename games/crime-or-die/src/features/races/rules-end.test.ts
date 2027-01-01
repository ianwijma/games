/** How a boat race ends, against the clock, at the end of the day, and how the boats of the game sail. See `rules.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import { pinsIn } from "../../map/testpins";
import { timesFor } from "./rules";
import { LAP, paperSea, past } from "./testrace";
import type { Course, RaceAsk } from "./types";


const pinned = pinsIn(new URL("./rules.json", import.meta.url));
const round = (v: number, by = 100) => Math.round(v * by) / by;

/** Somebody alone who races, right after the start. With friends: those joined. */
function started(what: "race" | "clock" = "race", name = "splashback", friends = 0) {
  const sea = paperSea();
  const ann = sea.joins("ann", name);
  const others = Array.from({ length: friends }, (_, n) =>
    sea.joins(`friend${n}`, name, { x: 0, y: 4 * (n + 1) }),
  );
  expect(sea.races.asks(ann.guest, what)).toBe(true);
  for (const { guest } of others) expect(sea.races.asks(guest, "race")).toBe(true);
  expect(ann.sees()?.phase).toBe("counts");
  while (ann.sees()?.phase === "counts") sea.step();
  return { ...sea, ann, others };
}

describe("the end", () => {
  test("pays by place, a part of what the day asks for, and less after every time that it paid", () => {
    const sea = started("race", "bobber", 3);
    const { races, earned, passes, run } = sea;
    // As much as a first day alone asks for, until the game says what it is.
    expect(races.base).toBe(5000);
    races.base = 7510;
    const all = [sea.ann, ...sea.others];
    for (const one of all) passes(one, 4);
    const ends = all.map((one) => one.sees()?.end);
    expect(ends.map((e) => [e?.place, e?.pay, e?.medal, e?.record])).toEqual([
      [1, 680, "none", false],
      [2, 380, "none", false],
      [3, 190, "none", false],
      [4, 0, "none", false],
    ]);
    expect(earned.map((e) => [e.who, e.pay])).toEqual([
      ["ann", 680],
      ["friend0", 380],
      ["friend1", 190],
    ]);
    expect(earned[0]?.at).toEqual([sea.ann.boat.x, sea.ann.boat.y]);
    // Again, in the other order. Who was paid gets 60% of the usual, and who was not gets all of it.
    run(0.1);
    expect(sea.ann.sees()?.phase).toBe("over");
    earned.length = 0;
    for (const one of all) one.lies({ x: 0, y: 3 * all.indexOf(one) });
    for (const one of all) expect(races.asks(one.guest, "race")).toBe(true);
    while (sea.ann.sees()?.phase === "counts") sea.step();
    for (const one of [...all].reverse()) passes(one, 4);
    expect(earned.map((e) => [e.who, e.pay])).toEqual([
      ["friend2", 680],
      ["friend1", 230],
      ["friend0", 110],
    ]);
  });

  test("their time stands still, and is by the hundredth of a second", () => {
    const { ann, passes, run, town, others } = started("race", "bobber", 1);
    const from = town.now - (ann.sees()?.time ?? 0);
    run(1.234);
    const before = ann.sees()?.time ?? 0;
    expect(before).toBe(round(town.now - from));
    passes(ann, 4);
    const { end, time, phase } = ann.sees() ?? {};
    expect(phase).toBe("on");
    expect(time).toBe(end?.time);
    expect(end?.time).toBe(round(end?.time ?? 0));
    run(3);
    expect(ann.sees()?.time).toBe(time);
    expect(others[0]?.sees()?.time).toBeGreaterThan((time ?? 0) + 2.9);
    // Who is there can do what they want: out of their boat, far away, or with a boat that burns.
    ann.hero.car = null;
    ann.lies({ x: -900, y: 0 });
    ann.boat.damage = 100;
    run(10);
    expect(ann.sees()).toMatchObject({ phase: "on", place: 1, time });
  });

  test("waits forty seconds for the rest, stays for nine, and then nothing is left", () => {
    const { ann, others, passes, run, races, town } = started("race", "bobber", 1);
    const [bob] = others as [(typeof others)[0]];
    passes(ann, 4);
    run(39.7);
    expect(ann.sees()?.phase).toBe("on");
    run(0.4);
    expect(ann.sees()?.phase).toBe("over");
    expect(bob.sees()).toMatchObject({ phase: "over", end: null });
    expect(bob.sees()?.time).toBeCloseTo(9, 0);
    run(8.7);
    expect(ann.sees()?.phase).toBe("over");
    run(0.4);
    expect(ann.sees()).toBeNull();
    expect(town.loose).toContain(ann.boat);
    ann.lies(LAP.start);
    expect(races.asks(ann.guest, "race")).toBe(true);
  });

  test("waits from the first one who is there, and not from the second", () => {
    const { ann, others, passes, run } = started("race", "bobber", 2);
    const [bob] = others as [(typeof others)[0]];
    passes(bob, 4);
    run(20);
    passes(ann, 4);
    run(18.5);
    expect(ann.sees()?.phase).toBe("on");
    run(2);
    expect(ann.sees()?.phase).toBe("over");
    expect([bob.sees()?.place, ann.sees()?.place]).toEqual([1, 2]);
  });

  test("comes after 420 seconds, also when nobody is there", () => {
    const { ann, run } = started();
    run(419.7);
    expect(ann.sees()?.phase).toBe("on");
    run(0.4);
    expect(ann.sees()).toMatchObject({ phase: "over", end: null });
  });

  test("another one can begin while the end is still on the screen, and the old boats sail off", () => {
    const { ann, passes, run, races, rivals } = started("race", "bobber");
    const old = rivals();
    passes(ann, 4);
    run(0.1);
    expect(ann.sees()?.phase).toBe("over");
    ann.lies(LAP.start);
    expect(races.asks(ann.guest, "race")).toBe(true);
    expect(ann.sees()).toMatchObject({ phase: "counts", of: 5, end: null });
    expect(rivals()).toHaveLength(8);
    for (const c of old) expect(ann.sees()?.foes).not.toContain(c.id);
  });
});

describe("against the clock", () => {
  /** One lap that takes so many seconds. */
  const laps = (sea: ReturnType<typeof started>, seconds: number) => {
    const { ann, run, races } = sea;
    if (ann.sees()?.phase !== "on") {
      ann.lies(LAP.start);
      expect(races.asks(ann.guest, "clock")).toBe(true);
      while (ann.sees()?.phase === "counts") sea.step();
    }
    const begin = sea.town.now - (ann.sees()?.time ?? 0);
    for (let k = 0; k < 3; k++) {
      ann.lies(past(k, -1));
      run(0.1);
      ann.lies(past(k, 1));
      run(0.1);
    }
    ann.lies(past(3, -1));
    while (sea.town.now - begin < seconds - 0.02) sea.step();
    ann.lies(past(3, 1));
    run(0.12);
    const end = ann.sees()?.end;
    if (!end) throw new Error("never there");
    run(9.3);
    expect(ann.sees()).toBeNull();
    return end;
  };

  test("every medal pays once a day, and gold at once pays the others too", () => {
    const sea = started("clock", "bobber");
    sea.races.base = 10_000;
    const [gold, silver, bronze] = timesFor(vehicleOf("bobber"), LAP);
    const says = (seconds: number) => {
      const { medal, pay, record, place } = laps(sea, seconds);
      expect(place).toBe(1);
      return [medal, pay, record];
    };
    expect(says(bronze + 1)).toEqual(["none", 0, true]);
    expect(says(bronze - 1)).toEqual(["bronze", 200, true]);
    expect(says(bronze - 0.5)).toEqual(["bronze", 0, false]);
    expect(says(gold - 1)).toEqual(["gold", 950, true]);
    expect(says(silver - 1)).toEqual(["silver", 0, false]);
    expect(says(gold - 1.5)).toEqual(["gold", 0, true]);
    expect(sea.earned.map((e) => e.pay)).toEqual([200, 950]);
  });

  test("the next day knows the best times of the last one, and pays every medal and every win as at first", () => {
    const [gold] = timesFor(vehicleOf("bobber"), LAP);
    /** What somebody gets who wins against the boats of the game. */
    const wins = (sea: ReturnType<typeof started>) => {
      sea.ann.lies(LAP.start);
      expect(sea.races.asks(sea.ann.guest, "race")).toBe(true);
      while (sea.ann.sees()?.phase === "counts") sea.step();
      sea.passes(sea.ann, 4);
      return sea.ann.sees()?.end?.pay;
    };
    const day = started("clock", "bobber");
    const first = laps(day, gold - 1);
    expect(first).toMatchObject({ medal: "gold", record: true });
    expect(first.pay).toBeGreaterThan(0);
    expect(laps(day, gold - 0.5)).toMatchObject({ medal: "gold", pay: 0, record: false });
    const won = [wins(day), wins(day)];
    expect(won).toEqual([450, 270]);

    const sea = paperSea();
    const next = { ...sea, ann: sea.joins("ann", "bobber"), others: [] };
    next.races.inherits(day.races);
    expect([...next.races.best]).toEqual([["ann|bobber", first.time]]);
    expect(laps(next, gold - 0.5)).toMatchObject({ medal: "gold", pay: first.pay, record: false });
    expect(wins(next)).toBe(450);
  });

  test("the best time is that of one kind of boat, and everybody has their own", () => {
    const sea = started("clock", "bobber");
    const { time } = laps(sea, 60);
    expect([...sea.races.best]).toEqual([["ann|bobber", time]]);
    laps(sea, 70);
    expect([...sea.races.best.values()]).toEqual([time]);
    sea.ann.lies(LAP.start);
    sea.races.asks(sea.ann.guest, "clock");
    expect(sea.ann.sees()?.best).toBe(time);
    sea.races.asks(sea.ann.guest, "stop");
    sea.ann.boat.vehicle = vehicleOf("splashback");
    sea.races.asks(sea.ann.guest, "clock");
    expect(sea.ann.sees()?.best).toBe(0);
  });

  test("a time that is exactly worth a medal is", () => {
    const { ann, races, town, run } = started("clock", "bobber");
    const [gold] = timesFor(vehicleOf("bobber"), LAP);
    for (let k = 0; k < 3; k++) {
      ann.lies(past(k, -1));
      run(0.1);
      ann.lies(past(k, 1));
      run(0.1);
    }
    ann.lies(past(3, -1));
    run(0.1);
    ann.lies(past(3, 1));
    // The very next look is at that time.
    Object.assign(races, { wait: 0, since: town.now + STEP - gold });
    run(STEP);
    expect(ann.sees()?.end).toMatchObject({ time: gold, medal: "gold" });
  });
});

describe("the day ends", () => {
  test("no race goes on, and its boats are gone. Those of who plays stay", () => {
    const { ann, passes, run, races, rivals, loose } = started("race", "bobber");
    races.stop();
    expect(ann.sees()).toBeNull();
    expect(loose).toEqual([ann.boat]);
    expect(rivals()).toEqual([]);
    // Also those that sail off already.
    ann.lies(LAP.start);
    races.asks(ann.guest, "race");
    races.asks(ann.guest, "stop");
    expect(rivals()).toHaveLength(4);
    races.stop();
    expect(loose).toEqual([ann.boat]);
    ann.lies(LAP.start);
    expect(races.asks(ann.guest, "race")).toBe(true);
    run(4);
    passes(ann, 1);
    expect(ann.sees()?.next).toBe(1);
  });

  test("also the very last boat that still sails off is gone", () => {
    const { ann, races, rivals, loose, run } = started();
    races.asks(ann.guest, "stop");
    for (const c of rivals().slice(1)) loose.splice(loose.indexOf(c), 1);
    run(0.1);
    expect(rivals()).toHaveLength(1);
    races.stop();
    expect(loose).toEqual([ann.boat]);
  });

  test("without a race there is nothing to end", () => {
    const { races, joins, loose, town } = paperSea();
    joins("ann");
    const gone = vi.spyOn(town, "remove");
    races.stop();
    expect(gone).not.toHaveBeenCalled();
    expect(loose).toHaveLength(1);
  });
});

describe("the boats of the game", () => {
  /** Where all of them are every five seconds, with how far each is and what its hands do. */
  const story = (sea: ReturnType<typeof started>, seconds: number) => {
    const all = sea.rivals();
    const rows: string[] = [];
    for (let t = 0; t < seconds; t += 5) {
      sea.run(5, true);
      const at = all.map((c) => {
        const { gas, turn } = sea.races.wishOf(c);
        return `${round(c.x, 10)},${round(c.y, 10)} ${round(gas)}/${round(turn)}`;
      });
      rows.push(`${sea.ann.sees()?.phase ?? "-"}: ${at.join(" | ")}`);
    }
    return rows;
  };

  test("sail round, each on a line of its own", () => {
    // Whoever plays lies still, so they are always far ahead.
    pinned("sail round", story(started(), 90));
  });
  test("sail faster when who plays is far ahead", () => {
    const sea = started();
    sea.passes(sea.ann, 3);
    pinned("sail after somebody", story(sea, 30));
  });
  test("go round an island, a wreck, a boat at its pier and one that sails there", () => {
    const sea = started();
    const { land, moored, taken, rounds, town } = sea;
    land.push({ x: 70, y: -10, r: 12 }, { x: 214, y: 110, r: 9 });
    town.free(vehicleOf("bobber"), [1, 2, 3], 0.5, 130, 4, 1);
    const pier = { dx: 0, dy: 1, dice: 0.5, name: "aquaholic" };
    moored.push(
      { ...pier, key: "a", x: 160, y: 212 } as never,
      { ...pier, key: "b", x: 90, y: 212 } as never,
    );
    taken.set("b", 0);
    rounds.push({ boat: "speedboat", x: 60, y: 208, dx: 1, dy: 0, v: 5 });
    pinned("sail round what lies there", story(sea, 70));
  });
  test("turn round at a dead end", () => {
    const sea = started();
    sea.land.push({ x: 60, y: 0, r: 25 }, { x: 40, y: 34, r: 14 }, { x: 40, y: -34, r: 14 });
    pinned("a dead end", story(sea, 20));
  });

  test("sail on round the lap when they are there, half as fast, and then until the end is gone", () => {
    const sea = started("race", "bobber");
    const rows = story(sea, 100);
    // The time of who is there stays what it was, also when they come by again.
    const { racers } = sea.races as unknown as { racers: { done: number | null }[] };
    const times = racers.map((r) => r.done);
    expect(times.filter((t) => t !== null)).toHaveLength(4);
    sea.run(60, true);
    expect(racers.map((r) => r.done)).toEqual(times);
    sea.passes(sea.ann, 4);
    expect(sea.ann.sees()?.end?.place).toBe(5);
    pinned("are there first", [...rows.slice(-5), ...story(sea, 10)]);
  });

  test("sail off, away from whoever is closest, and are gone when that is over 95 metres away", () => {
    const sea = started("race", "splashback", 1);
    const { ann, races, rivals, loose, asked } = sea;
    const [bob] = sea.others as [(typeof sea.others)[0]];
    bob.lies({ x: 0, y: 500 });
    races.asks(bob.guest, "stop");
    races.asks(ann.guest, "stop");
    const [one, two] = rivals();
    if (!one || !two) throw new Error("nobody races");
    for (const c of rivals()) if (c !== one && c !== two) loose.splice(loose.indexOf(c), 1);
    Object.assign(one, { x: 94.9, y: 0, vx: 0, vy: 0 });
    Object.assign(two, { x: 0, y: 95.1 });
    asked.length = 0;
    sea.run(0.1);
    expect(asked[0]).toEqual({ x: 94.9, y: 0 });
    expect(rivals()).toEqual([one]);
    expect(loose).not.toContain(two);
    // Straight on, and at 60% of its speed at most. From the other side it would turn round.
    expect(races.wishOf(one)).toEqual({ ...HANDS_OFF, gas: 1, turn: 0 });
    const { top } = DRIVES[one.vehicle.drive];
    one.vx = top * 0.6;
    sea.run(0.1);
    expect(races.wishOf(one).gas).toBeCloseTo(0.25, 5);
    Object.assign(one, { x: -50, y: 1, vx: 0 });
    sea.run(0.1);
    expect(races.wishOf(one)).toMatchObject({ turn: 1 });
    // With its bow right away from them it goes straight on.
    ann.lies({ x: 20, y: 10 });
    Object.assign(one, { x: 50, y: 50, dir: Math.atan2(40, 30) });
    sea.run(0.1);
    expect(races.wishOf(one).turn).toBeCloseTo(0, 9);
    expect(rivals()).toEqual([one]);
    // Somebody takes it: then it stays.
    ann.hero.car = one;
    sea.run(0.8);
    expect(rivals()).toEqual([]);
    expect(loose).toContain(one);
  });

  test("are gone at once when nobody plays any more", () => {
    const { races, ann, guests, run, loose, rivals } = started();
    races.asks(ann.guest, "stop");
    expect(rivals()).toHaveLength(4);
    guests.length = 0;
    run(0.1);
    expect(loose).toEqual([ann.boat]);
  });

  test("do nothing in a city without a harbour for them", () => {
    const { races, lap, run, ann } = started();
    lap.now = null as Course | null;
    run(1);
    expect(ann.sees()).toBeNull();
    for (const what of ["race", "clock"] as RaceAsk[])
      expect(races.asks(ann.guest, what)).toBe(false);
  });
});
