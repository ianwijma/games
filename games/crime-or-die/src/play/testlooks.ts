/**
 * The police, one look at a time, for tests in which everybody stands exactly where it just counts. In the empty street of `teststreet.ts`, with
 * only who the test puts there: nobody walks or drives by themselves, and nobody is sent. Who plays is made up here, with what `Guest` says of
 * them: what happens to them is written down, and it changes in them what it changes in the game.
 */
import { vi } from "vitest";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import type { City } from "../map/types";
import { CREW, lookOf } from "../people/folk";
import type { Walker } from "../traffic/walker";
import { policeOf, type TownPolice } from "./branches";
import { Floor } from "./floor";
import type { Guest, Hero } from "./guest";
import { type Beat, type Law, noLaw, QUIET_BEAT } from "./law";
import type { Loose } from "./loose";
import { Patrol } from "./patrol";
import { TICK } from "./patroltick";
import type { Premises } from "./premises";
import { testSpot } from "./testspot";
import { sameStreet } from "./teststreet";

const WHITE: Rgb = [240, 240, 240];
type Kind = keyof typeof CREW;
/** Somebody who plays, of whom a test may change everything. */
export type Player = { -readonly [Name in keyof Guest]: Guest[Name] } & { law: Law };

export function policeLooks(
  city: City,
  spot: { x: number; y: number } = testSpot(city),
  /** Puts something in the place of the police on that street, to look at them as they are made. */
  make: (town: ReturnType<ReturnType<typeof sameStreet>>["town"]) => TownPolice = policeOf,
) {
  const street = sameStreet(city, spot);
  return () => {
    const own = street();
    const { town, flow } = own;
    const police = make(town);
    police.strength = "normal";
    // Downtown they are stricter. This stops when the police have no `beat` any more, so a test does not go on without it.
    vi.spyOn(police as unknown as { beat: () => Beat }, "beat").mockReturnValue(QUIET_BEAT);
    Object.assign(town, { police });
    vi.spyOn(Patrol.prototype, "tick").mockImplementation(() => {});
    vi.spyOn(police.blocks, "tick").mockImplementation(() => {});
    vi.spyOn(police.cutters, "tick").mockImplementation(() => {});
    vi.spyOn(flow.rescue, "routeTo").mockReturnValue(null);
    town.guests.length = 0;
    let made = 0;

    /** Somebody who plays, on their feet, so many metres from the spot. */
    const player = (x = 0, y = 0, is: Partial<Player> = {}, body: Partial<Hero> = {}): Player => {
      const still = { dx: 1, dy: 0, v: 0, steps: 0, h: 0, z: 0, vx: 0, vy: 0, vz: 0, down: 0 };
      const hero: Hero = {
        ...{ ...still, x: spot.x + x, y: spot.y + y },
        ...{ car: null, rides: null, swims: false, flails: false, ...body },
      };
      const law = noLaw();
      const who: Player = {
        ...{ hero, law, near: own.me.near, shop: 0, shake: 0, threat: 0 },
        ...{ away: false, fair: true, gone: false, helpless: false, binned: false, flashy: false },
        focus: () => hero,
        holds: () => false,
        takes: () => false,
        ...{ struck: vi.fn(), blasted: vi.fn(), mugged: vi.fn(), glimpse: vi.fn() },
        ...{ quake: vi.fn(), bumped: vi.fn(), earned: vi.fn() },
        cuffed: vi.fn((car: Loose) => {
          law.cuffs = true;
          Object.assign(hero, { car: null, rides: car });
        }),
        freed: vi.fn(() => {
          law.cuffs = false;
          hero.rides = null;
        }),
        jailed: vi.fn(() => {
          law.cuffs = false;
          Object.assign(hero, { car: null, rides: null });
        }),
        ...is,
      };
      town.guests.push(who);
      return who;
    };
    /** Somebody on the street who works there, so many metres from the spot, and looks that way. */
    const someone = (
      x: number,
      y = 0,
      is: Partial<Walker> = {},
      kind: Kind = "officer",
    ): Walker => {
      const look = lookOf(CREW[kind], ++made);
      const w = flow.people.join(spot.x + x, spot.y + y, look, undefined, 900);
      if (!w) throw new Error("no street");
      return Object.assign(w, { state: "work", dx: 1, dy: 0, low: 0 }, is);
    };
    /** Officers on foot who belong together, without a car. */
    const unit = (...all: readonly Walker[]): Patrol => {
      const one = new Patrol(police);
      for (const w of all) one.enlist(w.look, Object.assign(w, { duty: true }));
      police.units.push(one);
      return one;
    };
    /** One of them alone. In a shop when `floor` is given. */
    const officer = (
      x: number,
      y = 0,
      is: Partial<Walker> = {},
      floor: Premises | null = null,
    ): Walker => {
      const w = someone(x, y, is);
      const [o] = unit(w).officers;
      if (o) o.floor = floor;
      return w;
    };
    const car = (name: string, x: number, y = 0, dir = 0, is: Partial<Loose> = {}): Loose =>
      Object.assign(town.free(vehicleOf(name), WHITE, 0.4, spot.x + x, spot.y + y, dir), {
        ...{ driven: false, ...is },
      });
    /** A patrol car with its two officers in it. */
    const patrol = (x: number, y = 0, dir = 0, name = "patrol"): Patrol => {
      const own = car(name, x, y, dir);
      own.aboard = [1, 2].map(() => lookOf(CREW.officer, ++made));
      const one = new Patrol(police);
      one.adopt(own);
      police.units.push(one);
      return one;
    };
    /** A shop with this number that officers can go into, and in which everybody sees everything that is on the same side of `wall`. */
    const shop = (id: number, is: Partial<Premises> = {}): Floor => {
      const at = { x: spot.x, y: spot.y };
      const floor: Floor = Object.assign(Object.create(Floor.prototype), {
        ...{ id, sight: 28, corners: 3, unit: { key: `shop ${id}`, house: { index: -1 } } },
        ...{ clear: () => true, holds: () => true, door: () => ({ ...at, in: at, out: at }) },
        ...is,
      });
      police["floors"].set(id, floor);
      return floor;
    };
    const look = (times = 1, each?: () => void) => {
      for (let k = 0; k < times; k++) {
        town.now += TICK;
        police.tick();
        each?.();
      }
    };
    return {
      ...{ ...own, police, player, someone, unit, officer, car, patrol, shop, look },
      here: spot,
    };
  };
}
export type Looks = ReturnType<ReturnType<typeof policeLooks>>;
