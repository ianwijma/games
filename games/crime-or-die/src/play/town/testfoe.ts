/**
 * An empty street for the tests of blows and shots: somebody with this in their hands, whom they are after, and what stands round them.
 * All of it is made by hand, so it stands right before or right behind the point where it begins to count. The town only writes down who
 * is told of it. One town for a whole file: see `teststreet.ts`.
 */
import { expect, vi } from "vitest";
import type { Box } from "../../drive/car";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { CREW, FOLK, lookOf } from "../../people/folk";
import type { Kind } from "../../people/look";
import { type Tool, toolOf } from "../../people/temper";
import type { Walker } from "../../traffic/walker";
import type { Guest, Hero } from "../guest";
import type { Kerb, Wall } from "../kerb";
import type { Loose } from "../loose";
import { PLAIN, testSpot } from "../testspot";
import { sameStreet } from "../teststreet";

const city = makeCity({ ...defaults(), ...PLAIN });
export const HERE = testSpot(city);
/** Nobody looks along the map, or half of the sums would be about nothing. */
export const TURNS = [0.6, 2.2, -1.9];
export const NOW = 50;
const RED: Rgb = [200, 60, 50];
const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;

export const close = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));
/** The first call of each of these came after that of the one before it. */
export function inOrder(...spies: { mock: { invocationCallOrder: number[] } }[]) {
  const order = spies.map(({ mock }) => mock.invocationCallOrder[0] ?? Number.NaN);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(order).not.toContain(Number.NaN);
}
/** So many metres that way from the spot, and so many to the right of that line. */
export const ahead = (way: number, far: number, side = 0) => ({
  x: HERE.x + Math.cos(way) * far - Math.sin(way) * side,
  y: HERE.y + Math.sin(way) * far + Math.cos(way) * side,
});
export const box = (
  at: { x: number; y: number },
  dir: number,
  long: number,
  wide: number,
): Box => ({
  ...{ ...at, dir, long, wide },
  ...STILL,
});

const kindOf = (name: string): Kind => {
  const kind = [...FOLK, ...Object.values(CREW)].find((k) => k.name === name);
  if (!kind) throw new Error(`Nobody is called ${name}`);
  return kind;
};
/** What stands round somebody. */
const nothing = () => ({
  ...{ kerbs: [] as Kerb[], panels: [], carts: [] },
  wallsAt: vi.fn((_h: number): Wall[] => []),
});
export type Around = ReturnType<typeof nothing>;

const street = sameStreet(city, HERE);
export function start() {
  const all = street();
  const { town, me, flow, police } = all;
  Object.assign(town, { now: NOW, thrown: 0 });
  town.guests.splice(0, town.guests.length, me);
  const harms = vi.spyOn(town, "harms").mockImplementation(() => {});
  const splash = vi.spyOn(town, "splash").mockImplementation(() => {});
  const nick = vi.spyOn(town, "nick").mockImplementation(() => {});
  const flash = vi.spyOn(town, "flash").mockImplementation(() => {});
  const bang = vi.spyOn(town, "bang").mockImplementation(() => {});
  const crack = vi.spyOn(town, "crack").mockImplementation(() => {});
  const crime = vi.spyOn(police, "crime").mockImplementation(() => {});
  const provoked = vi.spyOn(police, "provoked").mockImplementation(() => {});
  const enraged = vi.spyOn(police, "enraged").mockImplementation(() => {});
  const near = nothing();

  /** Somebody of this kind on the spot itself, who looks that way. */
  const person = (name = "walker", way = 0, more: Partial<Walker> = {}): Walker => {
    const w = flow.people.join(HERE.x, HERE.y, lookOf(kindOf(name), 7));
    if (!w) throw new Error("no street");
    const looks = { dx: Math.cos(way), dy: Math.sin(way) };
    return Object.assign(w, { state: "stand", left: 1e9, ...looks, ...more });
  };
  /** Somebody of the street who fights with this. */
  const fighter = (tool: Tool, way = 0, more: Partial<Walker> = {}): Walker => {
    const kind = kindOf(tool === "cane" ? "cane" : "walker");
    for (let k = 0; k < 256; k++) {
      const look = { ...lookOf(kind, 7), dice: k / 255 };
      if (toolOf(look) !== tool) continue;
      const w = person(kind.name, way, more);
      return Object.assign(w, { look });
    }
    throw new Error(`Nobody has a ${tool}`);
  };
  /** Somebody who plays, there. */
  const player = (at: { x: number; y: number }, body: Partial<Hero> = {}, more: object = {}) => {
    const mugged = vi.fn();
    const glimpse = vi.fn();
    const hero = { ...at, h: 0, v: 0, car: null, rides: null, ...body };
    const guest = { hero, near, sitsIn: null, mugged, glimpse, ...more } as unknown as Guest;
    return { guest, mugged, glimpse };
  };
  /** A loose car with nobody in it. */
  const make = (name: string, at: { x: number; y: number }, dir = 0, more: Partial<Loose> = {}) => {
    const car = town.free(vehicleOf(name), RED, 0.5, at.x, at.y, dir);
    return Object.assign(car, { driven: false, aboard: [], damage: 0 }, more);
  };
  return {
    ...{ ...all, me, near, person, fighter, player, make },
    ...{ harms, splash, nick, flash, bang, crack, crime, provoked, enraged },
  };
}
