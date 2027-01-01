/**
 * How they jump from boat to boat. The boats lie on a street, so everything stands exactly where a test wants it. Real boats at sea:
 * `play/decks.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { ON_ROUND, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { boxOfRound, LEAPS } from "../../play/afloat";
import { PLAIN, testSpot } from "../../play/testspot";
import { sameStreet } from "../../play/teststreet";
import { when } from "../../play/testwhen";
import type { Rounder } from "../../traffic/rounds";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
/** Which way everything here lies: no sine or cosine of it is 0 or 1. */
const DIR = 2.2;

const start = sameStreet(city, HERE);

/** From metres of its own to the map, and back. */
const lies = (x: number, y: number, way: number) => {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return {
    way,
    toMap: (a: number, b: number): [number, number] => [x + c * a - s * b, y + s * a + c * b],
    toOwn: (px: number, py: number): [number, number] => [
      (px - x) * c + (py - y) * s,
      (py - y) * c - (px - x) * s,
    ],
  };
};

describe("from boat to boat", () => {
  const sails = () => {
    const own = start();
    const { town, me } = own;
    const boat = own.seat("splashback", DIR);
    Object.assign(boat, { vx: 1, vy: 2 });
    const rounds = vi.spyOn(town, "floaters").mockReturnValue([]);
    const it = lies(boat.x, boat.y, DIR);
    /** Another boat, with one corner so many metres within reach of only the spot at `k` of theirs. */
    const corner = (box: { long: number; wide: number }, k: number, deep: number) => {
      const reach = boat.wide / 2 + LEAPS;
      const [cx, cy] = it.toMap(k * boat.long, deep);
      const [ox, oy] = lies(0, 0, DIR + Math.PI / 4).toMap(
        box.long / 2 + reach,
        box.wide / 2 + reach,
      );
      return { x: cx + ox, y: cy + oy, dir: DIR + Math.PI / 4 };
    };
    const other = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, HERE.x, HERE.y, 0);
    Object.assign(other, { ...it.toMap(0, 3), driven: false, vx: 1, vy: 2 });
    Object.assign(other, { x: it.toMap(0, 3)[0], y: it.toMap(0, 3)[1], dir: DIR });
    const next = () => me.alongside();
    return { ...own, boat, other, rounds, corner, next };
  };

  test("the one within reach of any of five spots along theirs", () => {
    const { boat, other, corner, next } = sails();
    for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) {
      // Not so deep that a spot beside it reaches it too.
      Object.assign(other, corner(other, k, -0.08));
      expect(next()?.get(), `at ${k}`).toBe(other);
      Object.assign(other, corner(other, k, 0.08));
      expect(next(), `beside ${k}`).toBeNull();
    }
    expect(boat.long * 0.2).toBeGreaterThan(0.5);
  });

  test("says what it is, for who sails along too", () => {
    const { me, hero, boat, other, next } = sails();
    expect(next()?.label).toBe(other.vehicle.label);
    Object.assign(hero, { car: null, rides: boat });
    expect(me.alongside()?.get()).toBe(other);
  });

  test("as fast as theirs, or nobody lands on it", () => {
    const { boat, other, next } = sails();
    const [vx, vy] = [boat.vx, boat.vy];
    for (const [by, is] of [
      [4.9, true],
      [5.1, false],
      [-4.9, true],
      [-5.1, false],
    ] as const) {
      Object.assign(other, { vx: vx + by * 0.6, vy: vy + by * 0.8 });
      expect(next() !== null, `${by}`).toBe(is);
      Object.assign(other, { vx: vx + by * 0.6, vy: vy - by * 0.8 });
      expect(next() !== null, `${by} the other way`).toBe(is);
    }
  });

  test("not out of anything else, and not when they cannot", () => {
    const { me, hero, seat, boat, next } = sails();
    const [car, ship] = [seat("merrow", DIR), seat("debtor", DIR)];
    hero.car = boat;
    const never = [
      [hero, { car: null }],
      [hero, { car }],
      [hero, { car: ship }],
      [me, { arrested: true }],
    ] as const;
    for (const [of, so] of never) {
      for (const c of [car, ship]) Object.assign(c, { vx: 1, vy: 2 });
      expect(when(of, so, next), JSON.stringify(Object.keys(so))).toBeNull();
    }
    vi.spyOn(me, "away", "get").mockReturnValue(true);
    expect(next()).toBeNull();
  });

  test("not to one that is lost, held, taken or full, nor to what is no boat", () => {
    const { town, other, next } = sails();
    expect(next()).not.toBeNull();
    expect(when(other, { damage: 100 }, next)).toBeNull();
    expect(when(other, { damage: 99 }, next)).not.toBeNull();
    expect(when(other, { vehicle: vehicleOf("merrow") }, next)).toBeNull();
    expect(when(other, { vehicle: vehicleOf("debtor") }, next)).toBeNull();
    const held = vi.spyOn(town, "isHeld").mockImplementation((c) => c === other);
    expect(next()).toBeNull();
    held.mockRestore();
    const driven = vi
      .spyOn(town, "driverOf")
      .mockImplementation((c) => (c === other ? {} : null) as never);
    expect(next()).toBeNull();
    driven.mockRestore();
    const crewed = vi.spyOn(town, "crewed").mockImplementation((c) => c === other);
    expect(next()).toBeNull();
    crewed.mockRestore();
    const seat = vi.spyOn(town, "hasSeat").mockImplementation((c) => c !== other);
    expect(next()).toBeNull();
    seat.mockRestore();
    expect(next()).not.toBeNull();
  });

  test("one that sails its round comes off it only when they land on it", () => {
    const { me, town, boat, other, rounds, next, run } = sails();
    town.remove(other);
    const round = (boatName: Rounder["boat"], x = boat.x, y = boat.y): Rounder => ({
      ...{ id: "r", x, y, dx: 0.6, dy: 0.8, v: 3, dice: 0.5, tractor: null },
      boat: boatName,
    });
    const off = vi.spyOn(town, "offRound").mockReturnValue(other);
    const [far, tug] = [round("tug", boat.x + 90), round("tug")];
    expect(Math.hypot(boxOfRound(tug).vx - boat.vx, boxOfRound(tug).vy - boat.vy)).toBeLessThan(5);
    rounds.mockReturnValue([far]);
    expect(next()).toBeNull();
    rounds.mockReturnValue([far, tug]);
    const to = next();
    expect(rounds).toHaveBeenLastCalledWith(boat.x, boat.y);
    expect(to?.label).toBe(vehicleOf(ON_ROUND.tug ?? "").label);
    expect(off).not.toHaveBeenCalled();
    expect(to?.get()).toBe(other);
    expect(off.mock.calls).toEqual([[tug]]);
    rounds.mockReturnValue([round(null)]);
    expect(next()?.label).toBe(vehicleOf("splashback").label);
    rounds.mockReturnValue([tug]);
    vi.spyOn(me, "drives").mockImplementation(() => {});
    off.mockClear();
    expect(me.jumpsOver()).toBe(true);
    const lost = [1, 2, 3, 4].map(() => {
      run(STEP / 2);
      return off.mock.calls.length;
    });
    expect(lost).toEqual([0, 0, 1, 1]);
  });

  test("the one that came loose first, and before any that sails its round", () => {
    const { town, other, rounds, next } = sails();
    const second = town.free(vehicleOf("bobber"), [9, 9, 9], 0.4, other.x, other.y, DIR);
    Object.assign(second, { driven: false, vx: 1, vy: 2 });
    const { x, y } = other;
    const round = { id: "r", x, y, dx: 0.6, dy: 0.8, v: 3, dice: 0.5, tractor: null, boat: "tug" };
    rounds.mockReturnValue([round as Rounder]);
    expect(next()?.get()).toBe(other);
    town.remove(other);
    expect(next()?.get()).toBe(second);
  });

  test("they let go of theirs first, and have the wheel of the other in the third step", () => {
    const { me, hero, other, boat, run } = sails();
    Object.assign(hero, { v: 2, z: -0.1, vz: 1, h: 1, rides: boat });
    const drives = vi.spyOn(me, "drives").mockImplementation(() => {});
    expect(me.jumpsOver()).toBe(true);
    const still = { v: 0, z: 0, vz: 0, h: 0, swims: true };
    expect(hero).toMatchObject({ ...still, car: null, rides: null });
    const after = [1, 2, 3, 4, 5].map(() => {
      run(STEP / 2);
      return drives.mock.calls.length;
    });
    expect(after).toEqual([0, 0, 1, 1, 1]);
    expect(drives.mock.calls).toEqual([[other]]);
    // Now there is none beside theirs: they have none.
    expect(me.jumpsOver()).toBe(false);
  });

  test("unless it is lost or taken by then, or they are not there any more", () => {
    const lands = (changes: (own: ReturnType<typeof sails>) => void) => {
      const own = sails();
      const drives = vi.spyOn(own.me, "drives").mockImplementation(() => {});
      own.me.jumpsOver();
      own.run(STEP / 2);
      own.run(STEP / 2);
      changes(own);
      own.run(STEP / 2);
      const many = drives.mock.calls.length;
      // A jump that went wrong is over: they do not get that wheel later, when nothing is in the way any more.
      Object.assign(own.hero, { down: 0, car: null, rides: null });
      own.other.damage = 0;
      vi.spyOn(own.town, "driverOf").mockReturnValue(null);
      for (let k = 0; k < 5; k++) own.run(STEP / 2);
      expect(drives).toHaveBeenCalledTimes(many);
      return many;
    };
    expect(lands(() => {})).toBe(1);
    expect(lands(({ other }) => Object.assign(other, { damage: 100 }))).toBe(0);
    expect(lands(({ other }) => Object.assign(other, { damage: 99 }))).toBe(1);
    expect(lands(({ hero }) => Object.assign(hero, { down: 0.2 }))).toBe(0);
    expect(lands(({ hero, boat }) => Object.assign(hero, { car: boat }))).toBe(0);
    expect(lands(({ hero, boat }) => Object.assign(hero, { rides: boat }))).toBe(0);
    expect(
      lands(({ town, other }) => {
        vi.spyOn(town, "driverOf").mockImplementation((c) => (c === other ? {} : null) as never);
      }),
    ).toBe(0);
  });
});
