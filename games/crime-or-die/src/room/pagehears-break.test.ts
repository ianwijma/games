/** What a page does not believe any more: when the town counted further, after a break in the connection, and after a night. See `pagehears.test.ts`. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import { body, car, carLook, folkLook, HERE, near, walker } from "./testnear";
import { must, onPage } from "./testpagehears";
import type { Near } from "./wire";

const { CAB, open, cars, words } = onPage();

afterEach(() => {
  vi.restoreAllMocks();
});
type Own = ReturnType<typeof open>;

describe("a town that counted further than this page did", () => {
  const HIGH = 50;
  test("takes what waits here for old news, so that gets the numbers after those", () => {
    const own = open();
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(101, { ack: 2 });
    own.mirror.pay(3);
    expect(own.says()).toMatchObject({ n: 3, r: [["pay", 3]] });
    // All of it arrived: that is no such town.
    own.hears(102, { ack: 3 });
    expect(own.says()).toMatchObject({ n: 4, r: [] });
    own.mirror.pay(4);
    own.hears(103, { ack: 5 });
    expect(own.says()).toMatchObject({ n: 6, r: [["pay", 4]] });
    own.hears(104, { ack: 6 });
    expect(own.says()).toMatchObject({ n: 7, r: [] });
  });

  test("and so does the report with which they got in", () => {
    const own = open({ cars });
    own.drives(own.numbered(7));
    own.hears(101, { cars, ack: HIGH });
    expect(own.me.hero.car).toBe(own.numbered(7));
    expect(own.says()).toMatchObject({ n: HIGH + 1, r: [["in", "c:7"]] });
    own.hears(102, { cars, ack: HIGH + 1 });
    expect(own.me.hero.car).toBeNull();
  });

  test("the one with which they got out, or off, and the last one about money", () => {
    const own = open({ cars });
    own.hears(101, { cars, car: 7 });
    expect(words(own)).toEqual(["out"]);
    own.hears(102, { cars, car: 7, ack: HIGH });
    expect(words(own)).toEqual(["out"]);
    own.hears(103, { cars, car: 7, ack: HIGH + 1 });
    expect([words(own), own.says().n]).toEqual([["out"], HIGH + 2]);

    const next = open({ cars });
    next.mirror.rideAlong(next.me, next.numbered(7));
    next.hears(101, { cars, ack: HIGH });
    expect(next.me.hero.rides).toBe(next.numbered(7));
    next.hears(102, { cars, ack: HIGH + 1 });
    expect(next.me.hero.rides).toBeNull();

    const last = open();
    last.me.score = 100;
    last.mirror.pay(1);
    last.hears(101, { ack: HIGH, money: 7 });
    expect(last.me.score).toBe(100);
    last.hears(102, { ack: HIGH + 1, money: 7 });
    expect(last.me.score).toBe(7);
  });
});

describe("after a break in the connection", () => {
  test("how they were counts for a new page, and not for one that was away", () => {
    const own = open({ health: 40, armour: 30, jails: 2, helped: 3 });
    const { me } = own;
    expect([Math.round(me.vitals.health), Math.round(me.vitals.armour)]).toEqual([40, 30]);
    const back = vi.spyOn(me, "comeBack");
    const [jailed, getUp] = [vi.spyOn(me, "jailed"), vi.spyOn(me, "getUp")];
    own.mirror.forget();
    own.hears(101, { health: 90, armour: 90, jails: 4, helped: 5 });
    for (const spy of [back, jailed, getUp]) expect(spy).not.toHaveBeenCalled();
    own.hears(102, { jails: 4, helped: 6 });
    for (const t of [103, 104]) own.hears(t, { jails: 5, helped: 6 });
    expect([jailed.mock.calls.length, getUp.mock.calls.length]).toEqual([1, 1]);
  });

  test("as long as nothing came in, what waits here stays here", () => {
    const own = open();
    own.mirror.pay(1);
    own.mirror.forget();
    expect(own.says().r).toEqual([]);
    own.hears(101);
    expect(own.says()).toMatchObject({ n: 1, r: [["pay", 1]] });
  });

  /** Three reports, of which the town knew two. Then it is away, and comes back with this number. */
  function away(ack: number) {
    const own = open();
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(101, { ack: 2, money: 50 });
    own.mirror.pay(3);
    own.mirror.forget();
    own.me.score = 40;
    own.hears(102, { ack, money: 60 });
    return own;
  }
  test("the same town: what waited goes there after all", () => {
    const own = away(2);
    expect(own.says()).toMatchObject({ n: 3, r: [["pay", 3]] });
    expect(own.me.score).toBe(40);
  });
  test("one that began again from a save: what waited was about a town that is gone", () => {
    for (const ack of [0, 1]) {
      const own = away(ack);
      expect(own.says()).toMatchObject({ n: ack + 1, r: [] });
      expect(own.me.score).toBe(60);
    }
  });

  /** They did this as the third thing, and then the town begins again from a save before that. */
  function again(does: (own: Own) => void, message: Partial<Near>) {
    const own = open({ cars });
    own.mirror.pay(1);
    own.mirror.pay(2);
    own.hears(101, { ack: 2, cars });
    does(own);
    own.mirror.forget();
    own.hears(102, { ack: 0, cars, ...message });
    return own;
  }
  test("it does not know that they got in, got out or sit beside somebody", () => {
    const drove = again((own) => own.drives(own.numbered(7)), {});
    expect(drove.me.hero.car).toBeNull();
    // In the save they drove that same one.
    const same = again((own) => own.drives(own.numbered(7)), { car: 7 });
    expect([same.me.hero.car, words(same)]).toEqual([same.numbered(7), []]);
    const got = again(
      (own) => {
        own.drives(own.numbered(7));
        own.me.hero.car = null;
        own.mirror.step();
      },
      { car: 7 },
    );
    // It has them in there, so it hears again that they got out.
    expect([words(got), got.says().n]).toEqual([["out"], 1]);
    const rode = again((own) => own.mirror.rideAlong(own.me, own.numbered(7)), {});
    expect(rode.me.hero.rides).toBeNull();
  });

  test("a car that it never heard of has no number to ask for", () => {
    let mine: Loose | null = null;
    const own = again(
      (o) => {
        mine = o.pulls();
        o.drives(mine);
      },
      // In the save they drove another one.
      { car: 8 },
    );
    expect(own.me.hero.car).toBeNull();
    expect(own.mirror.loose).not.toContain(mine);
    expect(own.mirror.loose).toHaveLength(2);
    expect(own.me.hero.x).toBeCloseTo(HERE.x + 6.5, 6);
  });

  test("everything that is loose is made again, but for what is theirs", () => {
    const all = [7, 8, 9, 10].map((id) => car(id, { look: carLook({ was: id, aboard: 0 }) }));
    const own = open({ cars: all });
    const { hero, machines } = own.me;
    const [drives, rides, holds, other] = all.map((c) => own.numbered(c.id)) as Loose[];
    Object.assign(hero, { car: drives, rides });
    machines.holds = must(holds);
    const mine = own.pulls();
    own.shows(100.2);
    own.mirror.forget();
    expect(own.mirror.loose).toEqual([drives, rides, holds]);
    expect(own.mirror.loose).not.toContain(other);
    expect(own.mirror.loose).not.toContain(mine);
    // Under the numbers that they had. Who sits beside a driver does not move that car by themselves.
    expect([...own.mirror.byId]).toEqual([
      [7, drives],
      [8, rides],
      [9, holds],
    ]);
    const until = [drives, rides, holds].map((c) => own.knows(must(c)).own);
    const [ever, never] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    expect(until).toEqual([ever, never, ever]);
  });

  test("one without a number has none after it either", () => {
    const own = open();
    const mine = own.pulls();
    own.me.hero.car = mine;
    own.mirror.forget();
    expect(own.mirror.byId.size).toBe(0);
    expect(own.knows(mine).id).toBe(0);
  });

  test("nobody is in the picture until there is news, and what came before does not count", () => {
    const looks = { look: folkLook(FOLK[0] as Kind), hangs: false };
    const look = { vehicle: CAB, colour: [9, 8, 7] as [number, number, number], dice: 0.3 };
    const all = {
      bodies: [body(1, { look: { ...look, trailer: null } })],
      walkers: [walker(3, { look: looks })],
    };
    const own = open(all);
    const there = () => [own.flow.bodies.length, own.flow.people.walkers.length];
    expect(there()).toEqual([1, 1]);
    own.mirror.forget();
    own.shows(100);
    expect(there()).toEqual([0, 0]);
    // Of an earlier moment than what was heard before: a town goes on from a save.
    own.hears(50, all);
    own.shows(50);
    expect(there()).toEqual([1, 1]);
    own.shows(60);
    expect(there()).toEqual([1, 1]);
  });
});

test("the first picture after a break moves nothing by itself: nobody knows how long that took", () => {
  const own = open();
  const air = {
    ...{ ...near(0, 0), h: 9, dir: 1, lx: 0, ly: 0, sees: false, whole: 1, falls: false },
    ...{ army: false, gun: "off" as const, gx: 0, gy: 0 },
  };
  own.hears(100.1, { air });
  own.shows(100.1);
  own.hears(100.2, { air: { ...air, ...near(10, 0) } });
  own.mirror.forget();
  own.shows(101);
  expect(own.mirror.systems.helicopters.flying).toMatchObject(near(0, 0));
  own.shows(101.05);
  expect(own.mirror.systems.helicopters.flying?.x).toBeGreaterThan(HERE.x + 3);
});

test("only the last eight messages say that something is gone", () => {
  const own = open();
  own.hears(101, { cars });
  for (let t = 102; t <= 110; t++) own.hears(t);
  // The picture is so far behind that nobody knows any more what was there then.
  own.shows(102.5);
  expect(own.mirror.loose).toHaveLength(2);
  own.shows(103.5);
  expect(own.mirror.loose).toEqual([]);
});

describe("after a night", () => {
  test("nothing of yesterday is left, and what was gone is back", () => {
    const own = open({ cars });
    const { mirror, me } = own;
    const [clean, overnight, forgets, back] = [
      vi.spyOn(mirror.mess, "clean"),
      vi.spyOn(mirror.systems.dealers, "overnight"),
      vi.spyOn(mirror.systems.callers, "forgets"),
      vi.spyOn(mirror.stands, "bringBack"),
    ];
    mirror.names.set("thing:1", { x: 1, y: 2, epoch: 0 }).set("thing:2", { x: 3, y: 4, epoch: -1 });
    mirror.systems.fire.all.push({} as never);
    mirror.effects.push({ kind: "glass", ...HERE, since: 0, size: 1 });
    mirror.systems.shells.all.push({} as never);
    mirror.systems.shells.pools.push({} as never);
    mirror.pay(1);
    mirror.pay(2);
    mirror.dawn();
    expect(mirror.loose).toEqual([]);
    expect([
      mirror.systems.fire.all,
      mirror.effects,
      mirror.systems.shells.all,
      mirror.systems.shells.pools,
    ]).toEqual([...[[], [], [], []]]);
    for (const spy of [clean, overnight, forgets]) expect(spy).toHaveBeenCalledTimes(1);
    expect(back.mock.calls).toEqual([
      ["thing:1", 1, 2],
      ["thing:2", 3, 4],
    ]);
    expect(mirror.names.size).toBe(0);
    // What was not told yet was about yesterday, and the numbers go on.
    own.hears(101, { ack: 0 });
    expect(own.says()).toMatchObject({ n: 1, r: [] });
    expect(me.hero.car).toBeNull();
  });

  test("the numbers of their reports go on, so nothing they do next is old news", () => {
    const own = open();
    for (const price of [1, 2, 3]) own.mirror.pay(price);
    own.mirror.dawn();
    expect(own.says()).toMatchObject({ n: 4, r: [] });
    own.hears(101, { ack: 3 });
    own.mirror.pay(4);
    expect(own.says()).toMatchObject({ n: 4, r: [["pay", 4]] });
  });

  test("the car they drove, and the one they sat in, are not something that they got out of", () => {
    const own = open({ cars });
    own.drives(own.numbered(7));
    own.me.hero.rides = own.numbered(8);
    own.mirror.step();
    Object.assign(own.me.hero, { car: null, rides: null });
    own.mirror.dawn();
    own.mirror.step();
    // The town goes on counting after a night. One that began again would make them forget what waits here, and hide it.
    own.hears(101, { ack: 1 });
    expect(own.says()).toMatchObject({ n: 2, r: [] });
  });
});
