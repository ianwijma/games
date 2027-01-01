/**
 * Tying a boat up and dropping its anchor: which boat it is about, what somebody can do with it, and what they remember of it. The boats lie
 * on a street, so everything stands exactly where a test wants it. At a real pier, with others: the scene `water/moor`.
 */
import { describe, expect, test, vi } from "vitest";
import { ROPE } from "../../drive/drift";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { LEAPS } from "../../play/afloat";
import type { Loose } from "../../play/loose";
import { PLAIN, testSpot } from "../../play/testspot";
import { asked, sameStreet } from "../../play/teststreet";
import { when } from "../../play/testwhen";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
/** Which way everything here lies: no sine or cosine of it is 0 or 1. */
const DIR = 2.2;
const [C, S] = [Math.cos(DIR), Math.sin(DIR)];
/** How far from its side somebody can still tie a boat up. */
const REACH = 2.2 + LEAPS;

const street = sameStreet(city, HERE);

/** They stand at the spot, in the middle of the water. `isDry`: where a pier is. */
function start(isDry: (x: number, y: number) => boolean = () => false) {
  const own = street();
  const { me, hero, town } = own;
  Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
  vi.spyOn(town.ground, "at").mockImplementation((x, y) => {
    return { water: !isDry(x, y), grip: 1, drag: 0 };
  });
  /** A boat with them so many metres along it from its middle, and so many across. */
  const lies = (a: number, b: number) => ({ x: HERE.x - C * a + S * b, y: HERE.y - S * a - C * b });
  const boat = (a: number, b: number, more: Partial<Loose> = {}, name = "splashback"): Loose => {
    const car = town.free(vehicleOf(name), [9, 9, 9], 0.4, HERE.x, HERE.y, DIR);
    return Object.assign(car, lies(a, b), { driven: false, moor: null }, more);
  };
  const does = () => me.canMoor()?.does ?? null;
  const about = () => me.canMoor()?.car ?? null;
  const moors = vi.spyOn(town, "moors");
  return { ...own, me, hero, town, lies, boat, does, about, moors };
}

describe("which boat", () => {
  test("the one that they steer, whatever lies beside it", () => {
    const { me, hero, boat, about } = start();
    const own = boat(0, 0);
    boat(0, 1, { dice: 0.1 });
    hero.car = own;
    expect(about()).toBe(own);
    // Somebody steers it, and that is they.
    own.driven = true;
    expect(about()).toBe(own);
    expect(when(own, { damage: 99 }, about)).toBe(own);
    for (const so of [
      { damage: 100 },
      { vehicle: vehicleOf("debtor") },
      { vehicle: vehicleOf("merrow") },
    ]) {
      // Not the one beside it either.
      expect(
        when(own, so, () => me.canMoor()),
        Object.keys(so)[0],
      ).toBeNull();
    }
  });

  test("on foot one within reach of any side of it", () => {
    const { boat, lies, about } = start();
    const own = boat(0, 0);
    const [end, side] = [own.long / 2, own.wide / 2];
    const at = (a: number, b: number) => when(own, lies(a, b), about) === own;
    for (const way of [1, -1]) {
      const [near, far] = [REACH - 0.01, REACH + 0.01];
      expect([at(way * (end + near), 0), at(way * (end + far), 0)], "its ends").toEqual([
        true,
        false,
      ]);
      expect([at(0, way * (side + near)), at(0, way * (side + far))], "its sides").toEqual([
        ...[true, false],
      ]);
      // Off a corner it is as the crow flies.
      const off = (d: number) => at(way * (end + d * 0.6), way * (side + d * 0.8));
      expect([off(near), off(far)], "its corners").toEqual([true, false]);
    }
    expect(at(0, 0)).toBe(true);
  });

  test("the closest one, and of two that are as close the first", () => {
    const { boat, lies, about } = start();
    const wide = vehicleOf("splashback").wide / 2;
    const [far, near, last] = [boat(0, wide + 2), boat(0, -wide - 1), boat(0, wide + 3)];
    expect(about()).toBe(near);
    Object.assign(near, lies(0, -wide - 2.5));
    expect(about()).toBe(far);
    Object.assign(far, lies(0, wide + 3.5));
    Object.assign(near, lies(0, wide + 3));
    Object.assign(last, lies(0, wide + 3));
    expect(about()).toBe(near);
  });

  test("none that is lost, or that somebody steers, and nothing but a small boat", () => {
    const { town, boat, about } = start();
    const own = boat(0, 2);
    expect(about()).toBe(own);
    expect(when(own, { damage: 99 }, about)).toBe(own);
    for (const so of [
      { damage: 100 },
      { driven: true },
      { vehicle: vehicleOf("debtor") },
      { vehicle: vehicleOf("merrow") },
    ]) {
      expect(when(own, so, about), Object.keys(so)[0]).toBeNull();
    }
    const driver = vi.spyOn(town, "driverOf").mockImplementation((c) => {
      return (c === own ? {} : null) as never;
    });
    expect(about()).toBeNull();
    // One that does not count does not end the list.
    const next = boat(0, 3);
    expect(about()).toBe(next);
    driver.mockRestore();
    expect(about()).toBe(own);
  });

  test("not while they ride along, lie down, fall, are indoors or are held", () => {
    const { me, hero, boat, about } = start();
    const own = boat(0, 2);
    expect(when(hero, { rides: own }, about)).toBeNull();
    expect(when(hero, { down: 0.1 }, about)).toBeNull();
    expect(when(hero, { z: 0.1 }, about)).toBeNull();
    for (const what of ["away", "held"] as const) {
      const so = vi.spyOn(me, what, "get").mockReturnValue(true);
      expect(about(), what).toBeNull();
      so.mockRestore();
    }
    expect(about()).toBe(own);
  });
});

describe("what they can do with it", () => {
  /** A pier of one metre, so many metres from the side of a boat that lies on the spot. */
  const pier = (off: number) => (x: number, y: number) => {
    const [dx, dy] = [x - HERE.x, y - HERE.y];
    return Math.abs(dy * C - dx * S - off) < 0.5 && Math.abs(dx * C + dy * S) < 9;
  };

  test("at a pier within reach they tie it up, and else there is the anchor", () => {
    const wide = vehicleOf("splashback").wide / 2;
    const at = (isDry: Parameters<typeof start>[0]) => {
      const { hero, boat, does } = start(isDry);
      hero.car = boat(0, 0);
      return does();
    };
    expect([at(() => false), at(pier(wide + 2)), at(pier(wide + 9))]).toEqual([
      ...["anchor", "tie", "anchor"],
    ]);
  });

  test("a piece of a pier that floats holds nothing, and of a pier beside it only that piece", () => {
    const wide = vehicleOf("splashback").wide / 2;
    const { town, hero, boat, does } = start(pier(wide + 2));
    hero.car = boat(0, 0);
    const under = vi.spyOn(town.systems.rafts, "under").mockReturnValue({} as never);
    expect(does()).toBe("anchor");
    // It asks about the spot where they would stand.
    for (const [x, y] of under.mock.calls) expect(pier(wide + 2)(x, y)).toBe(true);
    expect(under).toHaveBeenCalled();
    under.mockImplementation((x, y) =>
      (x - HERE.x) * C + (y - HERE.y) * S > 1 ? ({} as never) : null,
    );
    expect(does()).toBe("tie");
  });

  test("not when it goes too fast, unless it is held already", () => {
    const { hero, boat, does } = start();
    const own = boat(0, 0);
    hero.car = own;
    const goes = (v: number) => when(own, { vx: v * 0.6, vy: v * -0.8 }, does);
    expect([goes(2.49), goes(2.51)]).toEqual(["anchor", null]);
    for (const rope of [0, ROPE]) {
      own.moor = { x: own.x, y: own.y, rope };
      expect([does(), goes(9)]).toEqual(["free", "free"]);
    }
  });

  test("not in a race of their own. One that they only look at does not count", () => {
    const { me, hero, boat, does } = start();
    hero.car = boat(0, 0);
    const race = vi.spyOn(me, "race", "get").mockReturnValue({ mine: true } as never);
    expect(does()).toBeNull();
    hero.car.moor = { x: 0, y: 0, rope: 0 };
    expect(does()).toBeNull();
    hero.car.moor = null;
    race.mockReturnValue({ mine: false } as never);
    expect(does()).toBe("anchor");
  });
});

describe("they do it", () => {
  const MOVES = { vx: 0.6, vy: 0.4, spin: 0.2 };

  test("nothing, when they cannot", () => {
    const { me, moors } = start();
    me.mooring.berth = { x: 1, y: 2, name: "Bobber" };
    expect([me.moors(), moors.mock.calls.length]).toEqual([false, 0]);
    expect(me.mooring.berth).toEqual({ x: 1, y: 2, name: "Bobber" });
  });

  test("they tie it up or drop its anchor where it is, it stops, and they remember it", () => {
    for (const [isDry, rope] of [
      [() => false, ROPE],
      [() => true, 0],
    ] as const) {
      const { me, town, hero, boat, moors } = start(isDry);
      const own = boat(3, 1, MOVES, "bobber");
      hero.car = own;
      const { x, y } = own;
      // It tells the town first, and that one sees it as it still goes.
      const seen: object[] = [];
      moors.mockImplementation((_who, { vx, vy, spin }) => void seen.push({ vx, vy, spin }));
      expect(me.moors()).toBe(true);
      expect(asked(moors, { me, own })).toEqual([["me", "own", { x, y, rope }]]);
      expect(seen).toEqual([MOVES]);
      expect([own.vx, own.vy, own.spin]).toEqual([0, 0, 0]);
      expect(me.mooring.berth).toEqual({ x, y, name: vehicleOf("bobber").label });
      expect(town.loose).toContain(own);
    }
  });

  test("they let it go: it goes on as it went, and is no boat that they left somewhere", () => {
    const { me, hero, boat, moors } = start();
    const own = boat(0, 0, { ...MOVES, moor: { x: 1, y: 2, rope: ROPE } });
    hero.car = own;
    me.mooring.berth = { x: 1, y: 2, name: "Bobber" };
    expect(me.moors()).toBe(true);
    expect(asked(moors, { me, own })).toEqual([["me", "own", null]]);
    expect(own).toMatchObject({ ...MOVES, moor: null });
    expect(me.mooring.berth).toBeNull();
  });
});

describe("the boat that they left", () => {
  const LEFT = { name: "Bobber" };
  /** They left one at the spot, and stand so many metres from there. */
  const left = (far: number) => {
    const own = start();
    const berth = { ...LEFT, x: HERE.x, y: HERE.y };
    own.me.mooring.berth = berth;
    Object.assign(own.hero, { x: HERE.x + far * 0.6, y: HERE.y - far * 0.8 });
    return { ...own, berth };
  };

  test("none, as long as they left none", () => {
    expect(start().me.ownBoat).toBeNull();
  });

  test("from more than 60 metres they believe that it is there. Closer they see that it is gone, and forget it", () => {
    const far = left(60.1);
    expect([far.me.ownBoat, far.me.ownBoat]).toEqual([far.berth, far.berth]);
    const { me, hero } = left(59.9);
    expect(me.ownBoat).toBeNull();
    Object.assign(hero, { x: HERE.x + 500, y: HERE.y });
    expect(me.ownBoat).toBeNull();
  });

  test("it is there when a boat is held within its rope and a bit, and is no wreck", () => {
    const moor = { x: 0, y: 0, rope: ROPE };
    const sees = (more: Partial<Loose>, off = 0) => {
      const { me, boat, berth } = left(5);
      const at = { x: HERE.x - off * 0.8, y: HERE.y + off * 0.6 };
      // The first of the list is another one, far away.
      boat(0, 0, { moor, x: HERE.x + 90, y: HERE.y });
      boat(0, 0, { moor, ...at, ...more });
      boat(0, 0, { moor: null, x: HERE.x, y: HERE.y });
      const is = me.ownBoat;
      if (is) expect(is).toEqual(berth);
      return is !== null;
    };
    expect([sees({}), sees({}, ROPE + 7.9), sees({}, ROPE + 8.1)]).toEqual([true, true, false]);
    expect([sees({ moor: null }), sees({ damage: 99 }), sees({ damage: 100 })]).toEqual([
      ...[false, true, false],
    ]);
  });
});
