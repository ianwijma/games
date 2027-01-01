/**
 * A street of paper, for the tests of ragdolls: people, cars, walls, water and a shop that stand where the test puts them, and blood that is
 * written down in place of drawn. There is no city and nothing moves by itself, so somebody can lie just in the way, or just beside it.
 *
 * What stops a body, how high a ramp is and how a shop is turned are the rules of the game. Somebody who flies here flies on with the speed
 * that the test gave them: where they come down is up to the town, and not to their ragdoll.
 */
import { parked, STEP } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import type { Friend } from "../../people/health";
import type { Guest, Hero } from "../../play/guest";
import { Floors } from "../../play/height";
import type { Kerb, Wall } from "../../play/kerb";
import { PART } from "../../play/limp";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import type { Company } from "../../shops/company";
import { Inside } from "../../shops/inside";
import type { Person } from "../../shops/person";
import type { Body } from "../../traffic/body";
import type { Decks } from "../../traffic/decks";
import type { Hollows } from "../../traffic/hollows";
import type { Walker } from "../../traffic/walker";
import { Ragdolls } from "./rules";

type Spot = { x: number; y: number };
/** To a centimetre. The last digits of a sine are not the same in every version of Node. */
export const cm = (n: number) => Math.round(n * 100) / 100 + 0;
const rounded = (all: readonly number[]) => all.map(cm);

export function paperStreet() {
  /** The blood, in the order in which it fell. */
  const blood: [what: string, ...number[]][] = [];
  const bleeds =
    (what: string) =>
    (...given: number[]) =>
      void blood.push([what, ...rounded(given)]);
  const [guests, walkers, loose, bodies]: [Guest[], Walker[], Loose[], Body[]] = [[], [], [], []];
  /** Round water. `low`: it lies below the street. */
  const water: (Spot & { r: number; low?: boolean })[] = [];
  const floors = new Floors(
    { at: () => null } as unknown as Hollows,
    { over: () => false } as unknown as Decks,
  );
  const town = {
    ...{ guests, loose, floors, trailers: [], flow: { people: { walkers }, bodies } },
    mess: {
      ...{ spot: bleeds("spot"), spray: bleeds("spray") },
      ...{ smack: bleeds("smack"), drag: bleeds("drag") },
    },
    ground: {
      at: (x: number, y: number, below: boolean, h: number) => ({
        // As the real one: what lies deep is only found by who is deep down too.
        water: water.some(
          (w) => Math.hypot(w.x - x, w.y - y) < w.r && below === (w.low ?? false) && h < 0.5,
        ),
      }),
    },
    stands: { vehicleAt: (k: Kerb) => vehicleOf(k.name ?? "merrow") },
    // The same as `closest` of `town/guests.ts`.
    closest(x: number, y: number) {
      let best: { guest: Guest; far: number } | null = null;
      for (const guest of guests) {
        const at = guest.focus();
        const far = Math.hypot(at.x - x, at.y - y);
        if (!best || far < best.far) best = { guest, far };
      }
      return best;
    },
  };
  const dolls = new Ragdolls(town as unknown as Town);

  /** Somebody who plays, with what stands round them. */
  const guest = (x: number, y: number, more: Partial<Hero> = {}) => {
    const still = { vx: 0, vy: 0, vz: 0, z: 0, h: 0, v: 0, down: 0, dx: 1, dy: 0, steps: 0 };
    const hero: Hero = {
      ...{ x, y, ...still, car: null, rides: null, swims: false, flails: false },
      ...more,
    };
    const one = {
      ...{ hero, away: false, friends: [] as Friend[], company: null as Company | null },
      near: { walls: [] as Wall[], panels: [], kerbs: [] as Kerb[], carts: [] },
      focus: () => ({ x: hero.x, y: hero.y }),
      /** Who came into the shop from the street. */
      officers: [] as Walker[],
      shares: (w: Walker) => (one.officers.includes(w) ? one.company : null),
    };
    guests.push(one as unknown as Guest);
    return one;
  };
  const me = guest(0, 0);

  const walker = (x: number, y: number, more: Partial<Walker> = {}): Walker => {
    const still = { vx: 0, vy: 0, vz: 0, low: 0, dx: 1, dy: 0, hurt: false, state: "walk" };
    const w = { x, y, ...still, ...more } as unknown as Walker;
    walkers.push(w);
    return w;
  };
  const wall = (x: number, y: number, long: number, wide: number, dir = 0, more = {}) => {
    const w = { x, y, dir, long, wide, vx: 0, vy: 0, spin: 0, mass: 0, ...more };
    me.near.walls.push(w);
    return w;
  };
  const car = (x: number, y: number, vx = 0, vy = 0, name = "merrow"): Loose => {
    const c = { ...parked(vehicleOf(name), x, y, Math.atan2(vy, vx)), h: 0, vx, vy };
    loose.push(c as unknown as Loose);
    return c as unknown as Loose;
  };
  /** A car of the traffic, that drives along a straight line. */
  const body = (x: number, y: number, v: number, dx = 1, dy = 0): Body => {
    const own = { x, y, v, dx, dy, h: 0, s: 0, long: 4.4, wide: 1.9, kind: "car", trailer: null };
    const b = {
      ...own,
      locate(s: number, out: Spot) {
        [out.x, out.y] = [b.x + b.dx * s, b.y + b.dy * s];
      },
    } as unknown as Body;
    bodies.push(b);
    return b;
  };
  /** A shop of 8 by 6 metres with its corner at a spot, turned. What is in it: `shut` for walls, `pieces` for the rest. */
  const shop = (x: number, y: number, dir = 0, id = 200_000) => {
    const unit = { x, y, ux: Math.cos(dir), uy: Math.sin(dir) };
    const own = { id, unit, room: { wide: 8, deep: 6 }, people: [], shut: [], pieces: [] };
    const made = Object.create(Inside.prototype) as Inside;
    for (const [name, value] of Object.entries(own)) Object.defineProperty(made, name, { value });
    const person = (a: number, b: number, more: Partial<Person> = {}): Person => {
      const still = { va: 0, vb: 0, da: 1, db: 0, down: 0, hurt: false };
      const p = { a, b, ...still, ...more } as unknown as Person;
      (made.people as Person[]).push(p);
      return p;
    };
    return { inside: made, person, shut: own.shut as object[], pieces: own.pieces as object[] };
  };

  /** One step: who flies or drives goes on, and then their ragdolls. */
  const step = () => {
    for (const w of walkers) {
      if (w.state === "fly") [w.x, w.y] = [w.x + w.vx * STEP, w.y + w.vy * STEP];
    }
    for (const c of [...loose, ...bodies]) {
      const [vx, vy] = "vx" in c ? [c.vx, c.vy] : [c.dx * c.v, c.dy * c.v];
      [c.x, c.y] = [c.x + vx * STEP, c.y + vy * STEP];
    }
    dolls.moves();
  };
  const run = (steps: number, each?: () => void) => {
    for (let k = 0; k < steps; k++) {
      step();
      each?.();
    }
  };
  /** How somebody lies or stands: their middle, their head, a hand and a foot, and how much they bleed. */
  const lies = (who: object) => {
    const [d, limp] = [dolls.of(who), dolls.all.get(who)];
    if (!d || !limp) return "on their feet";
    const at = (i: number) => rounded([...d.p.slice(i * 3, i * 3 + 3)]).join(" ");
    const { head, handL, footR } = PART;
    const middle = rounded([d.x, d.y, d.z]).join(" ");
    const all = [middle, at(head), at(handL), at(footR)].join(", ");
    return `${d.mode}${d.asleep ? " asleep" : ""}: ${all}, bleeds ${cm(limp.open)}`;
  };
  return {
    ...{ town, dolls, blood, guests, walkers, loose, bodies, water, floors, me },
    ...{ guest, walker, wall, car, body, shop, step, run, lies },
    /** Somebody who is thrown that way, from now on. */
    thrown(x: number, y: number, vx: number, vy: number, more: Partial<Walker> = {}) {
      return walker(x, y, { state: "fly", vx, vy, vz: 2, ...more });
    },
    /** What they look like after each of so many steps, from now on. */
    film(who: object, ...after: number[]) {
      let done = 0;
      return after.map((n) => {
        run(n - done);
        done = n;
        return lies(who);
      });
    },
  };
}
