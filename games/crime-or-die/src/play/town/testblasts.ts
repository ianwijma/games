/** For the tests of explosions, `blasts*.test.ts`: a town where all that stands around is made by hand, and that writes down what it is asked. */
import { expect, vi } from "vitest";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Walker } from "../../traffic/walker";
import type { Bang } from "../bang";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import { policeTown } from "../testpolice";
import { PLAIN, testSpot } from "../testspot";

const RED: Rgb = [200, 60, 50];
/** Where it goes off. Whole numbers, so something can stand exactly as far away as it reaches. */
export const AT = { x: 1000, y: 500, h: 0 };
/** Nothing looks along the map, or half of the sums would be about nothing. */
export const TURNS = [0.6, 2.2, -1.9];
export const BANG: Bang = { wrecks: 4, pushes: 8, spreads: false, pays: 0 };
export const near6 = (n: number) => expect.closeTo(n, 6);
export const [MERROW, TANK, VAN, BIKE, BOAT, SHIP] = [
  ...["merrow", "army-tank", "patrol-van", "gravelgrin", "splashback", "debtor"],
] as [string, string, string, string, string, string];

/** So many metres from the bang, in that direction of the map. */
export const away = (far: number, dir = 0) => ({
  x: AT.x + Math.cos(dir) * far,
  y: AT.y + Math.sin(dir) * far,
});

/** Somebody who plays, and only what a bang asks of them. */
export const guest = (more: object = {}) =>
  ({
    ...{ shop: 0, hero: { x: 0, y: 0, car: null, rides: null } },
    ...{ blasted: vi.fn(), quake: vi.fn() },
    ...more,
  }) as unknown as Guest;

/** A town for one test file: call it once, at the top. `start` puts it back for each test. */
export function blastTown() {
  const city = makeCity({ ...defaults(), ...PLAIN });

  /** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
  const TOWN = policeTown(city, testSpot(city));
  /** Somebody else, who had to do with a car before. */
  const OTHER = guest();

  /** Nobody around, and a town that writes down what it is asked. It is as new every time. */
  function start() {
    vi.restoreAllMocks();
    const { town, flow, police } = TOWN;
    const me = guest();
    const other = guest();
    Object.assign(town, { now: 50, friendlyFire: true, lastBang: null });
    Object.assign(town, { banged: Number.NEGATIVE_INFINITY, lastTram: -9 });
    town.loose.length = 0;
    town.systems.fire.all.length = 0;
    town.chains.clear();
    town.guests.splice(0, 9, me);
    flow.bodies = [];
    flow.people.walkers.length = 0;
    const kerbs: Kerb[] = [];
    const nothing = () => {};
    const { people } = flow;
    const spies = {
      show: vi.spyOn(town, "show").mockImplementation(nothing),
      roundOf: vi.spyOn(town, "roundOf").mockReturnValue({ kerbs } as never),
      unpark: vi.spyOn(town, "unpark").mockReturnValue(null as never),
      outOfTraffic: vi.spyOn(town, "outOfTraffic").mockReturnValue(null),
      derail: vi.spyOn(town, "derail").mockReturnValue([]),
      kindle: vi.spyOn(town.systems.fire, "kindle").mockImplementation(nothing),
      wrecks: vi.spyOn(town.systems.drivein, "wrecks").mockImplementation(nothing),
      fells: vi.spyOn(town, "fells").mockImplementation(nothing),
      flee: vi.spyOn(town, "flee").mockImplementation(nothing),
      harms: vi.spyOn(town, "harms").mockImplementation(nothing),
      spares: vi.spyOn(town, "spares").mockReturnValue(false),
      takes: vi.spyOn(town.stands, "take").mockImplementation(nothing),
      shatters: vi.spyOn(town.systems.glass, "blast").mockImplementation(nothing),
      lights: vi.spyOn(town.systems.glass, "lights").mockImplementation(nothing),
      spreads: vi.spyOn(town.systems.fire.spread, "light").mockImplementation(nothing),
      oil: vi.spyOn(town.systems.oil, "light").mockImplementation(nothing as never),
      holed: vi.spyOn(town.systems.ships.spills, "hit").mockImplementation(nothing),
      ignite: vi.spyOn(town.mess, "ignite").mockImplementation(nothing),
      loud: vi.spyOn(town.systems.callers, "loud").mockImplementation(nothing),
      bares: vi.spyOn(police, "bares").mockImplementation(nothing),
      crime: vi.spyOn(police, "crime").mockImplementation(nothing),
      owns: vi.spyOn(police, "owns").mockReturnValue(false),
      provoked: vi.spyOn(police, "provoked").mockImplementation(nothing),
      alarm: vi.spyOn(people, "alarm").mockImplementation(nothing),
      hit: vi.spyOn(people, "hit").mockReturnValue(false),
      join: vi.spyOn(people, "join").mockReturnValue(null),
    };
    /** A car without anybody in it, that stands so far from the bang. */
    const make = (name: string, far = 0, dir = 0.6, more: Partial<Loose> = {}): Loose => {
      const car = town.free(vehicleOf(name), RED, 0.5, AT.x, AT.y, dir);
      const still = { vx: 0, vy: 0, spin: 0, h: 0, vh: 0 };
      return Object.assign(car, still, { driven: false, aboard: [], by: null }, away(far), more);
    };
    /** Somebody on the street. */
    const walks = (far: number, dir = 0, more: object = {}): Walker => {
      // Each of them is angry at somebody who has nothing to do with it.
      const own = { state: "walk", hurt: false, kind: { name: "clerk" }, foe: OTHER };
      const w = { ...away(far, dir), ...own, ...more };
      people.walkers.push(w as unknown as Walker);
      return w as unknown as Walker;
    };
    /** What stands on the street, on a line to the right of the bang. */
    const stands = (far: number, more: Partial<Kerb>, dir = 0): Kerb => {
      const k = { key: `thing:${kerbs.length}`, ...away(far, dir), h: 0.2, ...more } as Kerb;
      kerbs.push(k);
      return k;
    };
    /** One step of a car that is broken: `burn` is only asked by the town itself. */
    const burns = (car: Loose) => (town as unknown as { burn(c: Loose): void }).burn(car);
    return { town, flow, me, other, kerbs, ...spies, make, walks, stands, burns };
  }
  return { OTHER, start };
}
