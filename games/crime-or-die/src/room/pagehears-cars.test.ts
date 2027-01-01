/** What a page does with a message about loose cars, and how it knows whose each of them is. See `pagehears.test.ts`. */
import { afterEach, describe, expect, test, vi } from "vitest";
import { hashText } from "../map/num";
import { badgeOf } from "../play/garage";
import { car, carLook, near } from "./testnear";
import type { NearCar } from "./wire";
import { must, onPage } from "./testpagehears";


const { LORRY, CAB, YACHT, CRATE, open, cars, words } = onPage();

afterEach(() => {
  vi.restoreAllMocks();
});
type Own = ReturnType<typeof open>;

describe("a loose car", () => {
  const first = (
    own: Own,
    more: Partial<NearCar> = {},
    looks: Parameters<typeof carLook>[0] = {},
  ) => own.hears(101, { cars: [car(7, { look: carLook({ was: 7, ...looks }), ...more })] });

  test("is made from its looks, with what the town says of it", () => {
    const own = open();
    own.hears(101, { cars: [car(7)] });
    expect(own.mirror.loose).toEqual([]);
    first(own, { ...near(3, 4), dir: 2, police: "on", driver: 2, along: 1, load: 3, mends: 9 });
    const c = own.numbered(7);
    expect(c).toMatchObject({ ...near(3, 4), dir: 2, colour: [11, 22, 33], dice: 0.2, load: 3 });
    expect(c).toMatchObject({ aboard: [], driven: true, mates: 3, mends: 9, trailer: null });
    expect(c.vehicle.name).toBe("goliard");
    expect(own.knows(c)).toMatchObject({ id: 7, was: 7, driver: 2, along: 1, police: "on" });
    expect(own.knows(c)).toMatchObject({ held: false, own: Number.NEGATIVE_INFINITY });
    expect(own.mirror.byId.get(7)).toBe(c);
    // Everybody got out, and it was painted.
    first(own, {}, { aboard: 0, mates: 1, colour: [4, 5, 6] });
    expect(own.numbered(7)).toBe(c);
    expect(c).toMatchObject({ driven: false, mates: 1, colour: [4, 5, 6] });
    expect(own.knows(c)).toMatchObject({ driver: null, along: 0, police: null });
    // Without its looks that stays as it was.
    own.hears(102, { cars: [car(7)] });
    expect(c).toMatchObject({ driven: false, mates: 1, colour: [4, 5, 6] });
    first(own, {}, { aboard: 1 });
    expect(c.driven).toBe(true);
  });

  test("of a kind that this page does not know is not there", () => {
    const own = open();
    first(own, {}, { vehicle: 9999 });
    expect(own.mirror.loose).toEqual([]);
  });

  test("of the team has its badge, and of all others nobody here knows whose it is", () => {
    const own = open();
    const was = (name: string) => hashText(name) >>> 0;
    own.hears(101, {
      cars: [badgeOf(1), "thing:1"].map((name, k) =>
        car(7 + k, { look: carLook({ was: was(name) }) }),
      ),
    });
    expect([own.numbered(7).from, own.numbered(8).from]).toEqual([badgeOf(1), ""]);
  });

  test("with another kind of car under that number is another one", () => {
    const own = open({ cars });
    const old = own.numbered(7);
    first(own, {}, { vehicle: CAB });
    expect(own.mirror.loose).not.toContain(old);
    expect(own.numbered(7).vehicle.name).toBe("cab");
    expect(own.mirror.loose).toHaveLength(2);
  });

  test("the one they drive stays theirs then, and waits for its new number", () => {
    const own = open({ cars });
    const old = own.numbered(7);
    own.drives(old);
    first(own, {}, { vehicle: CAB });
    expect(own.mirror.loose).toContain(old);
    expect(own.knows(old).id).toBe(0);
    expect(own.numbered(7).vehicle.name).toBe("cab");
    expect(own.me.hero.car).toBe(old);
    // The town has them in number 7, and that is not another car than theirs.
    const cab = [car(7, { look: carLook({ was: 7, vehicle: CAB }) })];
    const next = open({ cars });
    const mine = next.numbered(7);
    next.drives(mine);
    next.hears(101, { car: 7, cars: cab, ack: 1 });
    expect([next.me.hero.car, next.knows(mine).id]).toEqual([mine, 0]);
    next.hears(102, { car: 7, cars: [car(7)], ack: 1 });
    expect([next.me.hero.car, next.knows(mine).id]).toEqual([mine, 7]);
    expect(next.mirror.loose).toHaveLength(2);
  });

  test("that they took loose themselves is not there twice", () => {
    const own = open();
    const mine = own.pulls(LORRY, "thing:9");
    mine.aboard = [{} as never];
    const other = own.pulls(LORRY, "thing:8");
    first(own, near(40, 4), { was: hashText("thing:9") });
    expect(own.numbered(7)).toBe(mine);
    expect(own.knows(mine)).toMatchObject({ id: 7, was: hashText("thing:9") });
    // It moves on by itself for a moment, from where it is here.
    expect(mine).toMatchObject({ ...near(5, 0), aboard: [], driven: true });
    expect(own.knows(mine).own).toBeCloseTo(100.45, 6);
    expect(own.knows(other).id).toBe(0);
    expect(own.mirror.loose).toHaveLength(2);
    // Now that it has a number, another one that came from there is another car.
    own.hears(102, { cars: [car(8, { look: carLook({ was: hashText("thing:9") }) })] });
    expect(own.numbered(8)).not.toBe(mine);
    expect(own.mirror.loose).toHaveLength(3);
  });

  test("of two that were called the same, the last one that they took gets the number", () => {
    const own = open();
    const [before, last] = [own.pulls(LORRY, "thing:9"), own.pulls(LORRY, "thing:9")];
    first(own, near(40, 4), { was: hashText("thing:9") });
    expect(own.numbered(7)).toBe(last);
    expect([own.knows(before).id, own.knows(last).id]).toEqual([0, 7]);
    // The next one with that name is the other.
    own.hears(102, { cars: [car(8, { look: carLook({ was: hashText("thing:9") }) })] });
    expect(own.numbered(8)).toBe(before);
    expect(own.mirror.loose).toEqual([before, last]);
  });

  test("that came from nothing is none of those that they took", () => {
    const own = open();
    const mine = own.pulls(LORRY, "");
    first(own, {}, { was: 0 });
    expect(own.numbered(7)).not.toBe(mine);
    expect(own.mirror.loose).toHaveLength(2);
  });

  test("a boat that exploded before they came lies under water already", () => {
    const sunk = (vehicle: number, damage: number) => {
      const own = open();
      first(own, { damage }, { vehicle });
      return own.numbered(7).sunk;
    };
    expect(sunk(YACHT, 100)).toBe(0.15);
    expect([sunk(YACHT, 99), sunk(LORRY, 100)]).toEqual([undefined, undefined]);
  });

  test("its trailer: hangs there from the first moment, and goes when the town says so", () => {
    const own = open();
    const trailer = { ...near(-9, 1), dir: 0.5 };
    first(own, { dir: 2, trailer }, { trailer: "logs" });
    const c = own.numbered(7);
    expect(c.trailer).toMatchObject({ kind: "logs", dir: 0.5 });
    // Without its looks nobody knows what it would be.
    own.hears(102, { cars: [car(7)] });
    expect(c.trailer).toBeNull();
    own.hears(103, { cars: [car(7, { trailer })] });
    expect(c.trailer).toBeNull();
    first(own, { trailer }, { trailer: "logs" });
    expect(c.trailer).toMatchObject({ kind: "logs", dir: 0.5 });
    const same = c.trailer;
    first(own, { trailer: { ...trailer, dir: 0.9 } }, { trailer: "logs", dice: 0.9 });
    expect(c.trailer).toBe(same);
    expect(c.dice).toBe(0.2);
    // The town knows that there is one before it says where.
    const next = open();
    first(next, { dir: 2 }, { trailer: "box" });
    expect(next.numbered(7).trailer).toBeNull();
  });

  test("something else on its trailer: it looks the same way, and other dice", () => {
    const own = open();
    const trailer = { ...near(-9, 1), dir: 0.5 };
    first(own, { trailer }, { trailer: "low" });
    const c = own.numbered(7);
    must(c.trailer).dir = 0.7;
    first(own, { trailer }, { trailer: "box", dice: 0.6 });
    expect(c.trailer).toMatchObject({ kind: "box", dir: 0.7 });
    expect(c.dice).toBe(0.6);
  });

  test("a crate that falls on it is on it then, when it is close and still falls", () => {
    /** Whether a loose thing is still there after a lorry beside it got something on its trailer. */
    const stays = (vehicle: number, dx: number, falls: boolean) => {
      const own = open();
      const trailer = { ...near(-9, 1), dir: 0 };
      first(own, { trailer }, { trailer: "low" });
      const thing = own.pulls(vehicle);
      const at = must(own.numbered(7).trailer);
      Object.assign(thing, { x: at.x + dx, y: at.y });
      if (!falls) own.knows(thing).own = 100;
      first(own, { trailer }, { trailer: "box" });
      return own.mirror.loose.includes(thing);
    };
    expect([stays(CRATE, 3.9, true), stays(CRATE, 4.1, true)]).toEqual([false, true]);
    expect([stays(CRATE, 0, false), stays(CAB, 0, true)]).toEqual([true, true]);
  });

  test("how a boat is held, unless they did that themselves a moment ago", () => {
    const own = open();
    const says = (moor: "tie" | "anchor" | null) => {
      first(own, {}, { vehicle: YACHT, moor });
      return own.numbered(7).moor?.rope ?? null;
    };
    expect(says("tie")).toBe(0);
    // About where the boat is.
    const { x, y, moor } = own.numbered(7);
    expect(moor).toEqual({ x, y, rope: 0 });
    expect(says(null)).toBeNull();
    expect(says("anchor")).toBeGreaterThan(0);
    own.mirror.now = 50;
    own.mirror.moors(own.me, own.numbered(7), null);
    own.mirror.now = 51.9;
    expect(says("anchor")).toBeNull();
    own.mirror.now = 52.1;
    expect(says("anchor")).toBeGreaterThan(0);
  });

  test("an anchor lies where the boat was when they first heard of it, wherever that drifts to after", () => {
    const own = open();
    /** The town says it again, and by now the boat is somewhere else on this page. */
    const says = (moor: "anchor" | null, x: number, y: number) => {
      Object.assign(own.numbered(7), { x, y });
      first(own, {}, { vehicle: YACHT, moor });
      const { moor: now } = own.numbered(7);
      return now && { x: now.x, y: now.y };
    };
    first(own, {}, { vehicle: YACHT });
    const here = { x: 3010, y: 2005 };
    expect(says("anchor", 3010, 2005)).toEqual(here);
    expect(says("anchor", 3014, 2001)).toEqual(here);
    expect(says("anchor", 3018, 1999)).toEqual(here);
    // Once it was loose, the next one lies somewhere else.
    expect(says(null, 3018, 1999)).toBeNull();
    expect(says("anchor", 3018, 1999)).toEqual({ x: 3018, y: 1999 });
  });

  test("on a hook, but not what they just let go of", () => {
    const own = open({ cars });
    const held = (c = own.numbered(7)) => {
      own.hears(101, { cars: cars.map((o) => ({ ...o, held: true })) });
      return own.mirror.isHeld(c);
    };
    expect(held()).toBe(true);
    own.knows(own.numbered(7)).own = 100.01;
    expect(held()).toBe(false);
    own.knows(own.numbered(7)).own = 100;
    expect(held()).toBe(true);
  });

  test("how it is: the town knows best, but for the car that they drive", () => {
    const own = open({ cars });
    const [other, mine] = [own.numbered(8), own.numbered(7)];
    own.drives(mine);
    const says = (more: Partial<NearCar>) =>
      own.hears(101, { car: 7, cars: cars.map((c) => ({ ...c, ...more })) });
    for (const c of [other, mine]) Object.assign(c, { damage: 50, mends: 3, flat: false });
    says({ damage: 30, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([30, 50]);
    says({ damage: 60, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([60, 60]);
    // The wire has 255 steps for 100, so it can come out a bit lower.
    says({ damage: 99, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([99, 99]);
    says({ damage: 99.6, mends: 3 });
    expect([other.damage, mine.damage]).toEqual([99.6, 100]);
    // Somebody hosed it down, or mended it.
    says({ damage: 10, mends: 4 });
    expect([other.damage, mine.damage, other.mends, mine.mends]).toEqual([10, 10, 4, 4]);
    // They mended it here, and the town does not know it yet.
    Object.assign(mine, { damage: 0, mends: 260 });
    says({ damage: 0, mends: 3, flat: true });
    expect([other.flat, mine.flat, other.mends, mine.mends]).toEqual([true, false, 3, 260]);
    says({ damage: 0, mends: 4, flat: true });
    expect([mine.flat, mine.mends]).toEqual([true, 260]);
    says({ mends: 4, load: 5 });
    expect([mine.flat, mine.load, other.load]).toEqual([false, 5, 5]);
  });

  test("what only who drives it does, they know themselves", () => {
    const own = open({ cars });
    const [other, mine] = [own.numbered(8), own.numbered(7)];
    own.drives(mine);
    const more = { braking: true, burst: true, locks: true, dim: true };
    const trailer = { ...near(-9, 1), dir: 0.5 };
    own.hears(101, {
      car: 7,
      cars: cars.map((c) => ({ ...c, ...more, trailer, look: carLook({ trailer: "box" }) })),
    });
    expect(other).toMatchObject(more);
    expect([mine.braking, mine.burst === true, mine.locks === true, mine.dim === true]).toEqual([
      ...[false, false, false, false],
    ]);
    expect([other.trailer?.kind, mine.trailer]).toEqual(["box", null]);
    // And each of them is its own.
    for (const word of ["braking", "burst", "locks", "dim"] as const) {
      own.hears(101, { car: 7, cars: cars.map((c) => ({ ...c, [word]: true })) });
      const { braking, burst, locks, dim } = other;
      const all = Object.entries({ braking, burst, locks, dim });
      expect(all.filter(([, on]) => on)).toEqual([[word, true]]);
    }
    own.hears(102, { car: 7, cars: cars.map((c) => ({ ...c, look: null })) });
    expect(other).toMatchObject({ braking: false, burst: false, locks: false, dim: false });
  });

  test.each([
    ["of another", 0],
    ["that they drive", 7],
  ])(
    "the fuse of a car %s: it burns for at most nine seconds, was over long ago, or does not burn",
    (_, mine) => {
      const own = open({ cars });
      const c = own.numbered(7);
      if (mine) own.drives(c);
      const fuse = (more: Partial<NearCar>) => {
        own.hears(101, { car: mine, cars: [car(7, more)] });
        return c.fuse;
      };
      expect(fuse({ fuse: true, damage: 90 })).toBe(9);
      c.fuse = 4;
      expect(fuse({ fuse: true, damage: 90 })).toBe(4);
      expect(fuse({ damage: 99.5 })).toBe(-2);
      expect(fuse({ damage: 99 })).toBe(Number.POSITIVE_INFINITY);
      expect(c.doused).toBe(false);
      fuse({ doused: true });
      expect(c.doused).toBe(true);
      // They drive it still.
      expect(own.me.hero.car).toBe(mine ? c : null);
    },
  );

  test("the water hears of it, with how it was here until now", () => {
    const own = open();
    const hears = vi.spyOn(own.mirror.depths, "hears").mockImplementation(() => {});
    first(own, { damage: 40 });
    first(own, { damage: 70 });
    const c = own.numbered(7);
    expect(hears.mock.calls).toEqual([
      [c, expect.objectContaining({ id: 7, damage: 40 }), null, 0.15],
      [c, expect.objectContaining({ id: 7, damage: 70 }), 40, 0.15],
    ]);
    // One that is in the water here goes down here, whatever the town says of its fire.
    Object.assign(c, { sunk: 0.3, fuse: 5, doused: true });
    first(own, { damage: 80, load: 4 });
    expect(c).toMatchObject({ sunk: 0.3, fuse: 5, doused: true, damage: 80, load: 4 });
    expect(hears).toHaveBeenCalledTimes(2);
  });
});

describe("whose car it is", () => {
  test("a new page sits in the car they were in, as soon as its looks are here", () => {
    const own = open({ car: 7, cars: [car(7)] });
    expect(own.me.hero.car).toBeNull();
    own.hears(101, { car: 7, cars });
    const c = own.numbered(7);
    expect(own.me.hero.car).toBe(c);
    expect(own.knows(c).own).toBe(Number.POSITIVE_INFINITY);
    expect(words(own)).toEqual([]);
    // They drive it at once: getting out now is news.
    own.me.hero.car = null;
    own.mirror.step();
    expect(words(own)).toEqual(["out"]);
    // And nobody puts them back in it.
    own.hears(102, { car: 7, cars, ack: 1 });
    expect([own.me.hero.car, words(own), own.says().n]).toEqual([null, ["out"], 2]);
  });

  test("or beside who drives it", () => {
    const own = open({ along: 7, cars: [car(7)] });
    own.hears(101, { along: 7, cars });
    expect(own.me.hero.rides).toBe(own.numbered(7));
    expect(words(own)).toEqual([]);
    own.me.hero.rides = null;
    own.mirror.step();
    expect(words(own)).toEqual(["off"]);
    own.hears(102, { along: 7, cars, ack: 1 });
    expect([own.me.hero.rides, words(own), own.says().n]).toEqual([null, ["off"], 2]);
  });

  test("not when the town had them in none in between, and not once they are in one", () => {
    const own = open({ car: 7, cars: [car(7)] });
    own.hears(101);
    own.hears(102, { car: 7, cars });
    expect(own.me.hero.car).toBeNull();
    // They got out, and the town did not hear it.
    expect(words(own)).toEqual(["out"]);
    own.hears(103, { car: 7, cars });
    expect(words(own)).toEqual(["out"]);
    own.hears(104, { car: 7, cars, ack: 1 });
    expect(words(own)).toEqual(["out"]);
    expect(own.says().n).toBe(2);
    const next = open({ car: 7, cars });
    next.me.hero.car = null;
    next.mirror.wheel = null;
    next.hears(101, { car: 7, cars });
    expect([next.me.hero.car, words(next)]).toEqual([null, ["out"]]);
  });

  test("beside somebody: the same", () => {
    const own = open({ along: 7, cars: [car(7)] });
    own.hears(101);
    own.hears(102, { along: 7, cars });
    own.hears(103, { along: 7, cars });
    expect([own.me.hero.rides, words(own)]).toEqual([null, ["off"]]);
    own.hears(104, { along: 7, cars, ack: 1 });
    expect([words(own), own.says().n]).toEqual([["off"], 2]);
    // Who drives does not sit beside anybody.
    const next = open({ cars });
    next.drives(next.numbered(8));
    next.hears(101, { car: 8, along: 7, cars, ack: 1 });
    expect([next.me.hero.rides, words(next)]).toEqual([null, []]);
  });

  test("while they are getting out of it nothing is sent twice", () => {
    const own = open({ cars });
    own.drives(own.numbered(7));
    own.hears(101, { car: 7, cars, ack: 1 });
    own.me.hero.car = null;
    own.hears(102, { car: 7, cars, ack: 1 });
    expect(words(own)).toEqual([]);
    own.mirror.step();
    own.hears(103, { car: 7, cars, ack: 1 });
    expect(words(own)).toEqual(["out"]);
  });

  test("a car that they took loose gets its number as soon as the town has them in it", () => {
    const own = open();
    const mine = own.pulls();
    own.drives(mine);
    const known = [car(9, { look: carLook({ was: 5 }) })];
    own.hears(101, { cars: known, car: 9 });
    // That is from before they got in.
    expect(own.knows(mine).id).toBe(0);
    const other = own.numbered(9);
    own.hears(102, { cars: known, car: 9, ack: 1 });
    expect(own.numbered(9)).toBe(mine);
    expect(own.mirror.loose).toEqual([mine]);
    expect(other).not.toBe(mine);
    expect([own.knows(mine).id, own.me.hero.car]).toEqual([9, mine]);
    // The same when nothing under that number was here yet.
    const next = open();
    const theirs = next.pulls();
    next.drives(theirs);
    next.hears(101, { car: 9, ack: 1 });
    expect(next.numbered(9)).toBe(theirs);
    expect(next.mirror.loose).toEqual([theirs]);
  });

  test("no car at all is not number 0 for the one that they took", () => {
    const own = open();
    const mine = own.pulls();
    own.drives(mine);
    const numbers = vi.spyOn(own.mirror.byId, "set");
    const f = own.knows(mine);
    own.hears(101, { car: 0, ack: 1 });
    // It goes in the same message, and its number with it. So look at what was written down meanwhile.
    expect(numbers.mock.calls).toEqual([]);
    expect(f.id).toBe(0);
    expect(own.mirror.numbered(0)).toBeNull();
    expect([own.me.hero.car, own.mirror.loose]).toEqual([null, []]);
  });

  test("the very first car of a town is as good as any other", () => {
    const one = [car(1, { look: carLook({ was: 1, aboard: 0 }) })];
    const own = open();
    const mine = own.pulls();
    own.drives(mine);
    for (const t of [101, 102]) own.hears(t, { car: 1, cars: [car(1)], ack: 1 });
    expect([own.me.hero.car, own.numbered(1)]).toEqual([mine, mine]);
    own.mirror.forget();
    expect(own.numbered(1)).toBe(mine);
    // It is another kind of car there now, and they are still in this one.
    const cab = [car(1, { look: carLook({ was: 1, vehicle: CAB }) })];
    own.hears(103, { car: 1, cars: cab, ack: 1 });
    expect([own.me.hero.car, own.knows(mine).id]).toEqual([mine, 0]);

    const next = open({ cars: one });
    next.mirror.rideAlong(next.me, next.numbered(1));
    next.hears(101, { along: 1, cars: one, ack: 1 });
    expect(next.me.hero.rides).toBe(next.numbered(1));

    const last = open({ cars: one });
    last.drives(last.numbered(1));
    last.hears(101, { cars: one, ack: 1 });
    expect(last.me.hero.car).toBeNull();
    expect(last.mirror.loose).toHaveLength(1);
  });

  test("somebody else was first: they stand beside it, and it goes where the town has it", () => {
    const own = open({ cars });
    const c = own.numbered(7);
    own.drives(c);
    // The town did not hear of it yet.
    own.hears(101, { cars });
    expect(own.me.hero.car).toBe(c);
    own.hears(102, { cars, ack: 1 });
    expect(own.me.hero).toMatchObject({ car: null, x: c.x + 1.5, y: c.y + 1.5 });
    expect(own.numbered(7)).toBe(c);
    expect(own.knows(c).own).toBe(100);
    // They did not get out of it themselves.
    own.mirror.step();
    expect(words(own)).toEqual([]);
  });

  test("the town has them in another one, or theirs is gone", () => {
    const own = open({ cars });
    const c = own.numbered(7);
    own.drives(c);
    own.hears(101, { cars, car: 7, ack: 1 });
    expect(own.me.hero.car).toBe(c);
    own.hears(102, { cars, car: 8, ack: 1 });
    expect(own.me.hero.car).toBeNull();
    const next = open({ cars });
    const gone = next.numbered(7);
    next.drives(gone);
    next.hears(101, { cars: cars.slice(1), ack: 1 });
    expect(next.me.hero.car).toBeNull();
    expect(next.mirror.loose).not.toContain(gone);
  });

  test("its looks are not here, so nobody knows its number yet", () => {
    const own = open();
    const mine = own.pulls();
    own.me.hero.car = mine;
    own.hears(101, { car: 0 });
    // The town has them in none.
    expect(own.me.hero.car).toBeNull();
    expect(own.mirror.loose).toEqual([]);
  });
});
