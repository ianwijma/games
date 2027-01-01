/**
 * Somebody in a warehouse or a yard, on paper: when they can pull the chain of the big door, what they can put on which truck, and what they
 * ask the town then. What the town does with it: `warehouses.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { speedOf } from "../../drive/car";
import type { Indoors } from "../../play/indoors";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { when } from "../../play/testwhen";
import type { World } from "../../play/world";
import { roomOf } from "../../shops/floors";
import { Inside } from "../../shops/inside";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { gateHere, loadsUp, openGate, stockHere } from "./player";
import { CITY, depotOf, gateOf, HALL, hallOn, standsOn, thing, truck } from "./testwarehouse";

describe("the chain of the big door", () => {
  const { chain } = depotOf(HALL);
  const insideOf = (u: Unit) => new Inside(u, roomOf(u));

  /** Somebody at the chain. In a room who plays is somebody else for the town than the one on their page: `self`. */
  function begin() {
    const said: unknown[][] = [];
    const stands = standsOn(said);
    const jobs: unknown[] = [];
    const own = { work: null as object | null, hasJob: false };
    const self = { id: "self" };
    const hero = { ...{ x: 0, y: 0, down: 0 }, car: null, rides: null };
    const me = {
      ...{ self, hero, inside: insideOf(HALL) as Inside | null },
      holes: { hole: null as Inside | null },
      town: {
        stands,
        systems: {
          warehouses: { liftGate: (...all: unknown[]) => void said.push(["lift", ...all]) },
          jobs: {
            sight(who: unknown) {
              jobs.push(who);
              return own.hasJob ? { work: own.work } : null;
            },
          },
        },
      },
    };
    const at = (a: number, b: number) => {
      [hero.x, hero.y] = onMapOf(HALL, a, b);
      return here();
    };
    const here = () => gateHere(me as unknown as Indoors);
    const opens = () => openGate(me as unknown as Indoors);
    at(chain.a, chain.b);
    return { me, hero, self, said, stands, jobs, own, at, here, opens };
  }

  test("they pull it, and the town hears who did that and at which door", () => {
    const { self, said, here, opens } = begin();
    expect(here()).toBe(HALL);
    expect(said).toEqual([]);
    expect(opens()).toBe(true);
    expect(said).toEqual([["lift", self, HALL]]);
    expect([said[0]?.[1] === self, said[0]?.[2] === HALL]).toEqual([true, true]);
  });

  test("within 1.3 metres of it, to every side", () => {
    const { at, said, opens } = begin();
    for (const [da, db] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.6, 0.8],
      [-0.8, 0.6],
    ] as const) {
      const far = (metres: number) => at(chain.a + da * metres, chain.b + db * metres) !== null;
      expect([far(1.29), far(1.31)], `${da}, ${db}`).toEqual([true, false]);
      expect(opens()).toBe(false);
    }
    expect(said).toEqual([]);
  });

  test("on their feet: not from a car, whoever drives it, and not from the floor", () => {
    const { hero, here, opens, said } = begin();
    const car = truck("merrow", 0, 0);
    for (const so of [{ car }, { rides: car }, { down: 0.1 }]) {
      expect(
        when(hero, so, () => [here(), opens()]),
        Object.keys(so)[0],
      ).toEqual([null, false]);
    }
    expect([said, here()]).toEqual([[], HALL]);
  });

  test("in the hall, or through a hole in its front. Where they are goes before what they look into", () => {
    const { me, here } = begin();
    const hall = me.inside;
    me.inside = null;
    expect(here(), "on the street").toBeNull();
    me.holes.hole = hall;
    expect(here()).toBe(HALL);
    const other = hallOn({ island: 1 });
    me.inside = insideOf(other);
    expect(here()).toBe(other);
    // A shop has no such door, whatever lies behind the hole.
    me.inside = { room: {}, unit: {}, toRoom: () => chain } as unknown as Inside;
    expect(here()).toBeNull();
    me.inside = { room: { halls: {} }, unit: {}, toRoom: () => chain } as unknown as Inside;
    expect(here()).toBeNull();
  });

  test("in a job that is about that door it takes longer, so the chain is not for that", () => {
    const { own, self, jobs, here, opens, said } = begin();
    own.hasJob = true;
    expect(here(), "a job about something else").toBe(HALL);
    own.work = { done: 0.5 };
    expect([here(), opens(), said]).toEqual([null, false, []]);
    own.work = null;
    expect(here()).toBe(HALL);
    expect(jobs.length).toBeGreaterThan(3);
    for (const who of jobs) expect(who).toBe(self);
  });

  test("as long as a piece of it is shut, and only of this hall", () => {
    const { stands, here, opens, said } = begin();
    const pieces = gateOf(HALL);
    for (const p of gateOf(hallOn({ island: 1 }))) stands.taken.add(p.key);
    expect(here()).toBe(HALL);
    for (const p of pieces.slice(1)) stands.taken.add(p.key);
    expect(here(), "half of it").toBe(HALL);
    stands.taken.add(pieces[0]?.key ?? "");
    expect([here(), opens(), said], "all of it").toEqual([null, false, []]);
  });
});

describe("supplies in a yard", () => {
  const [PALLET, BENCH, DRUM, TYRES] = ["spot:0:0", "spot:0:1", "spot:0:2", "spot:1:0"];

  /** Somebody in a yard that lies three metres high, with these things around them and these trucks. */
  function begin(kerbs: Kerb[] = [near(PALLET, 1)], loose: Loose[] = [parked(5)]) {
    const stands = standsOn([]);
    const asked: unknown[][] = [];
    const held = new Set<Loose>();
    const own = { answer: true };
    const hero = {
      ...{ x: 500, y: 700, h: 3, z: 0, down: 0, swims: false },
      car: null,
      rides: null,
    };
    const me = {
      ...{ hero, away: false, loose, near: { kerbs }, flow: { city: CITY } },
      self: { id: "self" },
      town: {
        stands,
        isHeld: (c: Loose) => held.has(c),
        systems: {
          warehouses: {
            loadsUp(...all: unknown[]) {
              asked.push(all);
              return own.answer;
            },
          },
        },
      },
      stockHere: () => stockHere(me as unknown as World),
    };
    const loads = () => loadsUp(me as unknown as World);
    return { me, hero, stands, asked, held, own, here: me.stockHere, loads };
  }
  /** A thing so many metres from them, and a truck so many metres from the pallet. */
  const near = (key: string, dx: number, dy = 0, high = 0) =>
    thing(key, 500 + dx, 700 + dy, 3 + high);
  const parked = (dx: number, more: Partial<Loose> = {}, name = "cratewell", dy = 0) =>
    truck(name, 501 + dx, 700 + dy, more);

  test("the button names the thing, and says how full the truck gets", () => {
    const [k, car] = [near(PALLET, 1), parked(5)];
    const says = (load: number | undefined, name = "cratewell", key = PALLET) =>
      begin([near(key, 1)], [parked(5, { load } as Partial<Loose>, name)]).here()?.label;
    const here = begin([k], [car]).here();
    expect(here).toEqual({ k, car, label: "Load the pallet: 1 of 6" });
    expect([here?.k === k, here?.car === car]).toEqual([true, true]);
    expect([says(0), says(2), says(5)]).toEqual([
      ...["Load the pallet: 1 of 6", "Load the pallet: 3 of 6", "Load the pallet: 6 of 6"],
    ]);
    expect(says(7, "flatbed", DRUM)).toBe("Load the cable drum: 8 of 8");
    expect(says(undefined, "mulligan", TYRES)).toBe("Load the stack of tyres: 1 of 3");
  });

  test("the closest one, and of two as far away the first", () => {
    const takes = (...all: Kerb[]) => all.indexOf(begin(all).here()?.k as Kerb);
    expect(takes(near(PALLET, 1.5), near(DRUM, -1), near(TYRES, 0, 1.2))).toBe(1);
    expect(takes(near(PALLET, 1.5), near(DRUM, 0, -1.6), near(TYRES, 0, 1.2))).toBe(2);
    expect(takes(near(PALLET, 1), near(DRUM, -1), near(TYRES, 0, 1))).toBe(0);
  });

  test("within 1.9 metres, and about as high as they stand", () => {
    const has = (...all: Kerb[]) => begin(all).here() !== null;
    expect([has(near(PALLET, 1.89)), has(near(PALLET, 1.91))]).toEqual([true, false]);
    expect([has(near(PALLET, 0, -1.89)), has(near(PALLET, 0, -1.91))]).toEqual([true, false]);
    expect([has(near(PALLET, 1, 0, 0.99)), has(near(PALLET, 1, 0, 1.01))]).toEqual([true, false]);
    expect([has(near(PALLET, 1, 0, -0.99)), has(near(PALLET, 1, 0, -1.01))]).toEqual([true, false]);
    expect(has()).toBe(false);
  });

  test("what nobody pays for, or is gone, does not hide what lies behind it", () => {
    const takes = (gone: string[], ...all: Kerb[]) => {
      const own = begin(all);
      for (const key of gone) own.stands.taken.add(key);
      return own.here()?.k.key ?? null;
    };
    expect(takes([], near(BENCH, 0.5))).toBeNull();
    expect(takes([], near(BENCH, 0.5), near(PALLET, 1))).toBe(PALLET);
    expect(takes([DRUM], near(PALLET, 1), near(DRUM, 0.5))).toBe(PALLET);
    expect(takes([PALLET], near(PALLET, 1))).toBeNull();
    expect(takes(["spot:1:0"], near(PALLET, 1)), "that one is on another island").toBe(PALLET);
    expect(takes([], near("lot:0:0", 0.5))).toBeNull();
  });

  test("on the truck that is closest to the thing, and not to them", () => {
    // They stand at 0, the pallet lies at 1, and these are so many metres from the pallet.
    const [left, right, far] = [parked(-4.5), parked(4), parked(9)];
    expect(begin(undefined, [far, left, right]).here()?.car).toBe(right);
    const [up, down] = [parked(0, {}, "cratewell", -7), parked(0, {}, "cratewell", 6)];
    expect(begin(undefined, [up, down]).here()?.car).toBe(down);
    const [one, two] = [parked(5), parked(-5)];
    expect(begin(undefined, [one, two]).here()?.car).toBe(one);
  });

  test("a truck that stands still within fourteen metres, with room, and that nobody holds", () => {
    const fits = (car: Loose) => begin(undefined, [car]).here() !== null;
    expect([fits(parked(13.99)), fits(parked(14.01))]).toEqual([true, false]);
    const side = (dy: number) => fits(parked(0, {}, "cratewell", dy));
    expect([side(-13.99), side(-14.01)]).toEqual([true, false]);
    const [slow, fast] = [parked(5, { vx: 0.59, vy: 0.79 }), parked(5, { vx: 0.61, vy: 0.81 })];
    expect([speedOf(slow) < 1, speedOf(fast) > 1]).toEqual([true, true]);
    expect([fits(slow), fits(fast)]).toEqual([true, false]);
    expect([fits(parked(5, { load: 6 })), fits(parked(5, {}, "merrow"))]).toEqual([false, false]);
    const [near, next] = [parked(3), parked(6)];
    const { held, here } = begin(undefined, [near, next]);
    held.add(near);
    expect(here()?.car, "the next one then").toBe(next);
    held.add(next);
    expect(here()).toBeNull();
    expect(begin(undefined, []).here()).toBeNull();
  });

  test("only on their own feet, on the street", () => {
    const { me, hero, here } = begin();
    const car = parked(5);
    for (const so of [{ car }, { rides: car }, { down: 0.1 }, { z: 0.1 }, { swims: true }]) {
      expect(when(hero, so, here), Object.keys(so)[0]).toBeNull();
    }
    expect(when(me, { away: true }, here)).toBeNull();
    expect(here()).not.toBeNull();
  });

  test("they put it on there when the town says so, and it is they themselves who do", () => {
    const { me, asked, own, loads } = begin();
    expect(loads()).toBe(true);
    expect(asked).toEqual([[me, me.near.kerbs[0], me.loose[0]]]);
    expect(asked[0]?.[0]).toBe(me);
    own.answer = false;
    expect([loads(), asked.length]).toEqual([false, 2]);
    me.near.kerbs = [];
    expect([loads(), asked.length]).toEqual([false, 2]);
  });
});
