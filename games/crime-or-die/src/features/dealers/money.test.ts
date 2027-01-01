/**
 * Whoever sells something is paid once, and nobody else is: two cars on two mats and two on one, a passenger, whoever leaves right after it,
 * a car that two want, one that was sold today already, and one that burns or goes under while the buyer has it. The owner's device is that
 * of the game, over a tiny city, and only the mats are put there by the test. What they pay for what: `play/offers.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Loose } from "../../play/loose";
import { PLAIN, testSpot } from "../../play/testspot";
import type { Town } from "../../play/town";
import { TICK } from "../../room/clock";
import { about, TestDay } from "../../room/testday";
import { open } from "../../room/testreports";
import { type Page, TestRoom } from "../../room/testroom";
import { NEUTRAL, type Report, type TownEvent } from "../../room/wire";
import { carOn, padOf } from "./testdealers";
import type { Wanted } from "./types";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const RED: Rgb = [200, 60, 60];
/** On dry land, twenty metres from each other, and one out at sea. */
const CHOP = padOf("chop", { x: 50, y: -50 });
const OTHER = padOf("chop", { x: 70, y: -50 });
const PRESS = padOf("press", { x: 60, y: -30 });
const SHED = padOf("loads", { x: 40, y: -70 });
const DOCK = padOf("dock", { x: 200, y: 60, foot: { x: 85, y: 0 } });
const buysHere = (town: Town) =>
  Object.assign(town.systems.dealers, { pads: [CHOP, OTHER, PRESS, SHED, DOCK] });

/** Ann and Bo, with ten dollars each. */
function start(mode: "roam" | "quota" = "roam") {
  const day = new TestDay({ mode });
  const { live } = day;
  if (mode === "quota") day.begins();
  else {
    day.arrives();
    day.goes();
  }
  // With days there is another one by now.
  const { town } = live;
  buysHere(town);
  for (const id of day.seats) day.guest(id).money = 10;
  /** Somebody sits at the wheel of a car that stands there. */
  const drives = (id: string, name: string, at: { x: number; y: number }, more = {}): Loose => {
    const car = town.free(vehicleOf(name), RED, 0.4, at.x, at.y, 0);
    Object.assign(car, { aboard: [], driven: false, ...more });
    town.board(day.guest(id), car);
    day.guest(id).hero.car = car;
    return car;
  };
  let nr = 1;
  /** What their page says in the next tick. */
  const says = (id: string, ...r: Report[]) => {
    day.says.set(id, { ...NEUTRAL, city: day.head.dice?.nr ?? 1, n: nr, r });
    nr += r.length;
  };
  const money = () => day.seats.map((id) => day.guest(id).money - 10);
  const goes = (seconds: number) => day.goes(Math.round(seconds / TICK));
  const wants = (...cars: [name: string, price: number][]) => {
    const list = cars.map(([name, price]) => ({
      ...{ name, price, colour: RED, x: 1, y: 2, area: "Here", sold: false },
    }));
    const wanted: Wanted = { nr: 1, cars: list };
    day.head.wanted = wanted;
    // All of them are parked somewhere, so nobody hides another one.
    live.hidden = () => carOn("merrow");
  };
  return { day, live, town, drives, says, money, goes, wants };
}
const wishes = (events: readonly TownEvent[]) =>
  about(events, "wish").map(({ by, name, much }) => [by, name, much]);

describe("two of them at the same moment", () => {
  test("on two mats: each is paid for their own, and the same kind brings the second one less", () => {
    const { town, drives, says, money, goes } = start();
    const [one, two] = [drives("ann", "fulmine", CHOP), drives("bo", "fulmine", OTHER)];
    says("ann", ["sell"]);
    says("bo", ["sell"]);
    goes(0.1);
    expect(money()).toEqual([840, 670]);
    expect(town.guests.map((g) => g.hero.car)).toEqual([null, null]);
    goes(5);
    expect([money(), town.loose.includes(one), town.loose.includes(two)]).toEqual([
      ...[[840, 670], false, false],
    ]);
  });

  test("on one mat: the first one is paid, and the other still has a car and no money", () => {
    const { day, town, drives, says, money, goes } = start();
    drives("ann", "fulmine", CHOP);
    const two = drives("bo", "nubbin", { x: CHOP.x + 1, y: CHOP.y });
    says("ann", ["sell"]);
    says("bo", ["sell"]);
    goes(0.1);
    expect([money(), day.guest("bo").hero.car === two]).toEqual([[840, 0], true]);
    goes(5);
    expect([money(), town.loose.includes(two)]).toEqual([[840, 0], true]);
    // Then it is free again.
    Object.assign(two, { x: CHOP.x, y: CHOP.y, damage: 0 });
    says("bo", ["sell"]);
    goes(0.1);
    expect(money()).toEqual([840, 350]);
  });
});

describe("one of them", () => {
  test("says it twice, in one message and in the next one, and is paid once", () => {
    const { town, drives, says, money, goes } = start();
    drives("ann", "fulmine", CHOP);
    says("ann", ["sell"], ["sell"]);
    goes(1);
    says("ann", ["sell"]);
    goes(5);
    expect([money(), town.systems.dealers.sold.get("fulmine")]).toEqual([[840, 0], 1]);
  });

  test("sells what is on the truck first, and then the truck, each once", () => {
    const { day, drives, says, money, goes } = start();
    const truck = drives("ann", "flatbed", SHED, { load: 3 });
    says("ann", ["sell"]);
    goes(0.1);
    expect([money(), truck.load, day.guest("ann").hero.car === truck]).toEqual([[240, 0], 0, true]);
    says("ann", ["sell"], ["sell"]);
    goes(6);
    expect([money(), day.guest("ann").hero.car]).toEqual([[240 + 650, 0], null]);
  });

  test("leaves the room right after it: the money goes along, and comes back once", () => {
    const { day, live, town, drives, says, money, goes } = start();
    const car = drives("ann", "fulmine", CHOP);
    says("ann", ["sell"]);
    goes(0.1);
    // The buyer is not done with it yet.
    expect(town.systems.dealers.deals).toHaveLength(1);
    live.leave("ann");
    day.away.add("ann");
    expect(live.save().kept.ann?.money).toBe(850);
    goes(5);
    expect([live.save().kept.ann?.money, town.loose.includes(car)]).toEqual([850, false]);
    live.join("ann");
    goes(0.1);
    expect(money()).toEqual([840, 0]);
  });

  test("a save has the money and not the car, as long as the buyer has it", () => {
    const { live, drives, says, goes } = start();
    const [car, left] = [drives("ann", "fulmine", CHOP), drives("bo", "nubbin", { x: 30, y: -60 })];
    const saved = () => (live.save().cars ?? []).map((c) => c.id);
    expect(saved()).toEqual([car.id, left.id]);
    says("ann", ["sell"]);
    goes(0.1);
    expect([saved(), live.save().kept.ann?.money]).toEqual([[left.id], 850]);
  });

  test("drives away, and somebody else gets nothing for that mat", () => {
    const { day, drives, says, money, goes } = start();
    drives("ann", "fulmine", { x: CHOP.x + 10, y: CHOP.y });
    says("ann", ["sell"]);
    says("bo", ["sell"]);
    goes(1);
    expect([money(), day.guest("ann").hero.car !== null]).toEqual([[0, 0], true]);
  });
});

test("who rides along gets out and is paid nothing, also when it is their page that says it", () => {
  const { day, town, drives, says, money, goes } = start();
  const car = drives("ann", "fulmine", CHOP);
  town.rideAlong(day.guest("bo"), car);
  says("bo", ["sell"]);
  goes(0.1);
  expect([money(), day.guest("bo").hero.rides === car]).toEqual([[0, 0], true]);
  says("ann", ["sell"]);
  goes(0.1);
  expect([money(), day.guest("bo").hero.rides]).toEqual([[840, 0], null]);
  goes(5);
  expect(money()).toEqual([840, 0]);
});

describe("a car that somebody wants today", () => {
  test("pays well for whoever is first, and the same moment somewhere else as any other car", () => {
    const { day, drives, says, goes, money, wants } = start();
    wants(["skarn", 2000], ["fulmine", 2900]);
    goes(0.1);
    drives("ann", "skarn", CHOP);
    drives("bo", "skarn", OTHER);
    says("ann", ["sell"]);
    says("bo", ["sell"]);
    const events = goes(0.1);
    expect(money()).toEqual([2000, 350]);
    expect(wishes(events)).toEqual([["ann", "skarn", 2000]]);
    expect(day.head.wanted.cars.map((c) => c.sold)).toEqual([true, false]);
    // Everybody hears it once, and the next one of that kind is one too many already.
    expect(wishes(goes(5))).toEqual([]);
    drives("bo", "skarn", OTHER);
    says("bo", ["sell"]);
    expect([wishes(goes(0.1)), money()]).toEqual([[], [2000, 350 + 280]]);
  });

  test("two of the list at once: each of them pays what that one is worth", () => {
    const { day, drives, says, goes, money, wants } = start();
    wants(["skarn", 2000], ["fulmine", 2900]);
    goes(0.1);
    drives("ann", "fulmine", CHOP);
    drives("bo", "skarn", OTHER);
    says("ann", ["sell"]);
    says("bo", ["sell"]);
    expect(wishes(goes(0.1))).toEqual([
      ["ann", "fulmine", 2900],
      ["bo", "skarn", 2000],
    ]);
    expect([money(), day.head.wanted.cars.every((c) => c.sold)]).toEqual([[2900, 2000], true]);
  });

  test("with dents everybody hears what was paid for it, and not what it is worth without them", () => {
    const { drives, says, goes, money, wants } = start();
    wants(["skarn", 2000], ["fulmine", 2900]);
    goes(0.1);
    drives("ann", "skarn", CHOP, { damage: 25 });
    drives("bo", "fulmine", OTHER, { damage: 10 });
    says("ann", ["sell"]);
    says("bo", ["sell"]);
    expect(wishes(goes(0.1))).toEqual([
      ["ann", "skarn", 1500],
      ["bo", "fulmine", 2610],
    ]);
    expect(money()).toEqual([1500, 2610]);
  });

  test("in the press nobody wanted it, and it is still on the list", () => {
    const { day, drives, says, goes, money, wants } = start();
    wants(["skarn", 2000]);
    goes(0.1);
    drives("ann", "skarn", PRESS);
    says("ann", ["sell"]);
    expect([wishes(goes(5)), money()]).toEqual([[], [90, 0]]);
    expect(day.head.wanted.cars[0]?.sold).toBe(false);
  });

  test("the one that is on a hit list too pays what the buyer says, and nothing for the list", () => {
    const { day, live, town, drives, says, goes, money, wants } = start();
    wants(["skarn", 2000]);
    const hit = { kind: "wreck", text: 0, pays: 700, x: 50, y: -50, state: "open", until: 0 };
    const own = { nr: 1, hits: [{ ...hit, key: "hit:0", name: "skarn" }] };
    Object.assign(day.head.hits, { ann: own });
    // There is no other car for them in this city.
    live.aims.again = () => null;
    const car = drives("ann", "skarn", CHOP);
    Object.assign(car, { from: "hit:0" });
    town.known.set("hit:0", car);
    says("ann", ["sell"]);
    goes(0.1);
    expect(money()).toEqual([2000, 0]);
    goes(6);
    expect([money(), day.guest("ann").tally.hits]).toEqual([[2000, 0], 0]);
  });
});

/** What somebody gets for a car of theirs that explodes, wherever it stands. That has nothing to do with the buyer. */
const BANG = 350;

describe("while the buyer has it", () => {
  test("a wreck that burns in the press is paid once, also when it explodes in there", () => {
    const { day, town, drives, says, money, goes } = start();
    const car = drives("ann", "fulmine", PRESS, { damage: 90, fuse: 1 });
    // Far enough away to see it.
    day.stands("bo", 0, -80);
    says("ann", ["sell"]);
    goes(0.1);
    expect(money()).toEqual([90, 0]);
    Object.assign(day.guest("ann").hero, { x: 0, y: -80 });
    goes(2);
    expect([money(), car.damage, town.loose.includes(car)]).toEqual([[90 + BANG, 0], 100, true]);
    goes(3);
    expect([money(), town.loose.includes(car), town.systems.dealers.cubes.length]).toEqual([
      ...[[90 + BANG, 0], false, 1],
    ]);
  });

  test("a boat that is full of holes by then goes under the cover, and the money stays", () => {
    const { town, drives, says, money, goes } = start();
    const boat = drives("bo", "aquaholic", DOCK);
    says("bo", ["sell"]);
    goes(0.1);
    expect(money()).toEqual([0, 840]);
    boat.damage = 100;
    goes(6);
    expect([money(), town.loose.includes(boat), town.systems.dealers.deals]).toEqual([
      ...[[0, 840 + BANG], false, []],
    ]);
  });
});

test("the better deal of the team is for every one of them, and the money for who sold it", () => {
  const { day, drives, says, money, goes, town } = start("quota");
  const { wallet } = day.run;
  Object.assign(day.run.ups, { cars: 2 });
  goes(0.1);
  expect(town.systems.dealers.better).toBe(2);
  for (const id of day.seats) day.guest(id).money = 10;
  drives("ann", "fulmine", CHOP);
  drives("bo", "flatbed", SHED, { load: 1 });
  says("ann", ["sell"]);
  says("bo", ["sell"]);
  goes(0.1);
  // A fifth more of 840 and of 80. Nothing of it goes to the bank by itself.
  expect([money(), day.run.wallet]).toEqual([[1010, 100], wallet]);
  expect(day.seats.map((id) => day.guest(id).tally.earned)).toEqual([1010, 100]);
});

describe("what a page says of it", () => {
  /** A page with two cars on it that somebody could sell, and every report it sends with its number. */
  const page = () => {
    const both = open();
    const send = vi.spyOn(both.mirror, "send");
    const sent = () =>
      send.mock.calls.map(([r], k) => [r[0], send.mock.results[k]?.value as number] as const);
    return { ...both, sent };
  };

  test("a load goes up once, and the next one again. Nothing was on it: then it says nothing", () => {
    const { mirror, car, sent } = page();
    const [one, two] = [Object.assign(car(1), { load: 3 }), Object.assign(car(4), { load: 1 })];
    expect([mirror.systems.dealers.unloads(one, SHED), one.load]).toEqual([240, 0]);
    const [[, first] = []] = sent();
    expect([sent().map(([kind]) => kind), mirror.paid]).toEqual([["sell"], first]);
    // There is nothing left, and this one does not buy it.
    expect([
      mirror.systems.dealers.unloads(one, SHED),
      mirror.systems.dealers.unloads(two, PRESS),
      two.load,
    ]).toEqual([...[null, null, 1]]);
    expect([sent().length, mirror.paid]).toEqual([1, first]);
    expect(mirror.systems.dealers.unloads(two, SHED)).toBe(80);
    // News of their money from before the last of them is old.
    expect([sent().length, mirror.paid]).toEqual([2, sent()[1]?.[1]]);
    expect(mirror.paid).toBeGreaterThan(first ?? Number.NaN);
  });

  test("a car goes up once, and the second one on that mat not", () => {
    const { mirror, car, sent } = page();
    expect([
      mirror.systems.dealers.sell(car(1), PRESS),
      mirror.systems.dealers.sell(car(4), PRESS),
    ]).toEqual([90, null]);
    expect([sent().map(([kind]) => kind), mirror.paid]).toEqual([["sell"], sent()[0]?.[1]]);
    expect(mirror.systems.dealers.sell(car(4), { ...PRESS })).toBeTypeOf("number");
    expect([sent().length, mirror.paid]).toEqual([2, sent()[1]?.[1]]);
  });
});

describe("on two pages, through the real wire", () => {
  const settings = {
    ...{ ...defaults(), ...PLAIN, traffic: 0, walkers: 0 },
    ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
  };
  const city = makeCity(settings);
  const HERE = testSpot(city);
  const mat = padOf("chop", { x: HERE.x, y: HERE.y, dx: 1, dy: 0 });

  /** Both sit in a car of their own on the same mat. */
  function both() {
    const room = new TestRoom(city, settings, 2, 0.06);
    room.run(0.5);
    const [a, b] = room.pages as [Page, Page];
    for (const town of [room.live.town, a.mirror, b.mirror]) {
      Object.assign(town.systems.dealers, { pads: [mat] });
    }
    const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
    const cars = [a, b].map((page, n) => {
      const [x, y] = [mat.x, mat.y + (n ? 1.9 : -1.9)];
      const car = room.live.town.free(vehicleOf("nubbin"), RED, 0.4, x, y, 0);
      Object.assign(car, { aboard: [], driven: false });
      Object.assign(page.me.hero, { x, y: y + (n ? 1.6 : -1.6), ...still });
      room.run(0.6);
      // Into this one, also when a parked one stands closer by.
      const own = page.mirror.numbered(car.id);
      if (!own) throw new Error(`${page.id} does not see it`);
      page.mirror.board(page.me, own);
      page.me.hero.car = own;
      room.run(0.6);
      expect(room.live.guests.get(page.id)?.hero.car, page.id).toBe(car);
      return car;
    });
    const money = () => [a, b].map((page) => room.live.guests.get(page.id)?.money ?? Number.NaN);
    return { room, a, b, cars, money };
  }

  test("both think that they sold it, and only the first one did: the other page hears that, and can do it again", () => {
    const { room, a, b, cars, money } = both();
    const before = money();
    expect([a.me.sale()?.price, b.me.sale()?.price]).toEqual([350, 350]);
    expect([a.me.sell(), b.me.sell()]).toEqual([true, true]);
    expect([a.me.score, b.me.score]).toEqual(before.map((much) => much + 350));
    room.run(1);
    const [first, second] = before as [number, number];
    expect(money()).toEqual([first + 350, second]);
    expect([a.me.score, b.me.score]).toEqual(money());
    room.run(4);
    const { loose } = room.live.town;
    expect(cars.map((c) => loose.includes(c))).toEqual([false, true]);
    expect([money(), b.me.score]).toEqual([[first + 350, second], second]);
  });
});
