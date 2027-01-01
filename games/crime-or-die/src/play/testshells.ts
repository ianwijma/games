/**
 * A street of paper, for the tests of what flies and burns: people, cars, trees and walls that stand where the test puts them, just close
 * enough or just too far. There is no city and nothing moves by itself.
 *
 * **Only the street is made up.** What stops something on its way (`shots.ts`), which fires there are in one list (`town/fire.ts`), who is in
 * the same place as whom (`town/rubble.ts`) and who is the closest (`town/guests.ts`) is worked out by the game itself. What the town is asked
 * goes in one list, in its order, with a name in the place of everybody and everything. And **what the town does back at once happens here too:**
 * a parked car comes loose, a helicopter that had enough falls. A bang does nothing by itself: who needs that puts it in `town.burst`.
 */
import { type Box, parked } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { CREW, FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import type { Body } from "../traffic/body";
import type { Walker } from "../traffic/walker";
import type { Pool } from "./flying";
import type { Guest } from "./guest";
import type { Kerb } from "./kerb";
import type { Loose } from "./loose";
import type { Nearby } from "./nearby";
import type { Town } from "./town";
import { flames } from "./town/fire";
import { closest } from "./town/guests";
import { together } from "./town/rubble";

type Spot = { x: number; y: number };
/** Nobody can look at these in a whole: every one of them is a name in what the town was asked. */
export type Told = readonly [what: string, ...all: unknown[]];

const WALKER = FOLK.find((k) => k.name === "walker") as Kind;

export function paperStreet() {
  const told: Told[] = [];
  const names = new Map<unknown, string>();
  const named = <T>(name: string, one: T): T => {
    names.set(one, name);
    return one;
  };
  const tells =
    (what: string) =>
    (...all: unknown[]) => {
      told.push([what, ...all.map((one) => names.get(one) ?? one)]);
    };
  const walkers: Walker[] = [];
  const bodies: object[] = [];
  const loose: Loose[] = [];
  const guests: Guest[] = [];
  /** Shops that are open to the street, and where: only within so many metres, as the town asks it. */
  const open = new Map<number, Spot>();
  /** A ship lies here, and its deck is so high. */
  const decks: { from: number; to: number; h: number }[] = [];
  /** The floors of buildings that burn. */
  const floors: Pool[] = [];
  /** It falls once it had enough, as in the game: also in the middle of a step. */
  const helicopters = {
    ...{ flying: null as (Partial<Spot> & { h?: number; falls?: unknown }) | null, lasts: 100 },
    hit(much: number, by: Guest | null) {
      tells("hit")(much, by);
      const { flying } = helicopters;
      helicopters.lasts -= much;
      if (flying && helicopters.lasts <= 0) flying.falls = true;
    },
  };

  const town = {
    ...{ now: 100, friendlyFire: true, loose, guests },
    flow: {
      ...{ bodies, people: { walkers, alarm: tells("alarm") } },
      // What goes one step at a time never looks that far.
      finder: {
        housesIn() {
          throw new Error("Nothing flies that far in one step");
        },
      },
    },
    stands: {
      isOpenAt(shop: number, x: number, y: number, reach: number) {
        const at = open.get(shop);
        return at !== undefined && Math.hypot(at.x - x, at.y - y) < reach;
      },
      vehicleAt: () => vehicleOf("merrow"),
    },
    systems: {
      helicopters,
      glass: { throughWindow: tells("throughWindow") },
      oil: { light: tells("oil") },
      fire: {
        light: tells("lights"),
        spread: { all: floors, light: tells("spread"), catches: tells("catches") },
      },
      ships: {
        under: (x: number, _y: number, h: number) =>
          decks.find((d) => d.h === h && x >= d.from && x <= d.to) ?? null,
      },
    },
    closest: (x: number, y: number) => closest(asTown, x, y),
    together: (a: number, b: number, x: number, y: number) => together(asTown, a, b, x, y),
    get flames() {
      return flames(asTown);
    },
    ...{ show: tells("show"), flash: tells("flash"), burst: tells("burst"), boom: tells("boom") },
    ...{ throwsDown: tells("throwsDown"), torch: tells("torch") },
    dent(c: Loose, much: number, ...all: unknown[]) {
      tells("dent")(c, much, ...all);
      c.damage = Math.min(100, c.damage + much);
    },
    /** What stood or drove there is loose from then on, and out of its own list: so these lists change while somebody walks them. */
    unpark(k: Kerb) {
      tells("unpark")(k);
      for (const { near } of guests) {
        const kerbs = near.kerbs as Kerb[];
        if (kerbs.includes(k)) kerbs.splice(kerbs.indexOf(k), 1);
      }
      return car(`${names.get(k)}, loose`, k.x, k.y, { h: k.h });
    },
    outOfTraffic(b: Body) {
      tells("outOfTraffic")(b);
      bodies.splice(bodies.indexOf(b), 1);
      return car(`${names.get(b)}, loose`, b.x, b.y, { h: b.h });
    },
  };
  const asTown = town as unknown as Town;
  const car = (name: string, x: number, y: number, more: object = {}) => {
    const own = { ...parked(vehicleOf("merrow"), x, y, 0), h: 0, damage: 0, ...more };
    const made = named(name, own as unknown as Loose);
    loose.push(made);
    return made;
  };

  /** What stands round somebody: nothing, until a test puts something there. */
  const nearby = () => {
    const walls: Box[] = [];
    const near = { walls, kerbs: [], panels: [], carts: [], wallsAt: () => walls };
    return near as unknown as Nearby & { walls: Box[] };
  };
  const still = { vx: 0, vy: 0, spin: 0 };
  const walker = (name: string, x: number, y: number, more: object = {}) => {
    const own = { x, y, low: 0, state: "walk", kind: WALKER, ...more };
    const w = named(name, own as unknown as Walker);
    walkers.push(w);
    return w;
  };
  return {
    ...{
      town: asTown,
      told,
      tells,
      named,
      open,
      decks,
      floors,
      helicopters,
      nearby,
      guests,
      loose,
    },
    /** What the town was asked since the last time, or only of these kinds. */
    heard(...kinds: string[]): Told[] {
      const all = told.splice(0);
      return kinds.length === 0 ? all : all.filter(([what]) => kinds.includes(what));
    },
    /** Somebody who plays. */
    guest(
      name: string,
      x: number,
      y: number,
      { hero = {}, ...more }: { [k: string]: unknown } = {},
    ) {
      const body = { x, y, h: 0, car: null, rides: null, ...(hero as object) };
      // Where they look is where they are: nobody works a crane here.
      const focus = () => body;
      const own = { near: nearby(), away: false, shop: 0, focus, ...more, hero: body };
      const guest = named(name, own as unknown as Guest & { near: ReturnType<typeof nearby> });
      guests.push(guest);
      return guest;
    },
    walker,
    soldier: (name: string, x: number, y: number) => walker(name, x, y, { kind: CREW.soldier }),
    /** A tree, a parked car or something that breaks, round somebody. */
    kerb(name: string, near: Nearby, what: Kerb["what"], x: number, y: number, more: object = {}) {
      const own = { key: name, x, y, dx: 1, dy: 0, dice: 0.5, h: 0, what, ...more };
      const k = named(name, own as unknown as Kerb);
      near.kerbs = [...near.kerbs, k];
      return k;
    },
    /** A wall across the way from the west to the east, or turned. */
    wall(near: ReturnType<typeof nearby>, x: number, y: number, dir = 0) {
      near.walls.push({ x, y, dir, long: 0.4, wide: 6, mass: 0, ...still });
    },
    car,
    /** Something in the traffic, that goes to the east. */
    body(name: string, x: number, y: number, more: object = {}) {
      const own = { ...{ x, y, h: 0, s: 0, v: 0, long: 4, wide: 2, kind: "car" } };
      const locate = (s: number, at: Spot) => Object.assign(at, { x: x + s, y });
      const b = named(name, { ...own, vehicle: vehicleOf("merrow"), locate, ...more });
      bodies.push(b);
      return b;
    },
  };
}
