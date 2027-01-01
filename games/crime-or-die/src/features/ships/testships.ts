/**
 * A sea of paper, for the tests of ships: container ships, ferries, boats, people and things that lie where the test puts them, and a town that
 * writes down what it is asked to do. There is no city and nothing moves by itself, so something can stand just on the edge.
 *
 * Ships, how one is lost, and its crew are those of the game. What the town does for them here follows the rules of the real one, and where
 * it is easier it says so.
 */
import { parked, STEP } from "../../drive/car";
import { type Rgb, type Vehicle, vehicleOf } from "../../drive/vehicles";
import type { Look } from "../../people/look";
import type { Drop } from "../../play/drop";
import type { Guest, Hero } from "../../play/guest";
import type { Kerb, Wall } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Patch } from "../../play/slick";
import type { Town } from "../../play/town";
import { SHIP, type Vessel } from "../../play/vessel";
import type { Sailing } from "../../traffic/ferries";
import type { Course, Rounder } from "../../traffic/rounds";
import type { Walker } from "../../traffic/walker";
import { Ships } from "./rules";

type Spot = { x: number; y: number };
/** Metres round a spot in which the real lists also give what is not asked for. */
const [ABOUT, BLOCK] = [25, 60] as const;
const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** A way of a container ship that goes straight to the east along `y`, and begins again after `long` metres. */
export const straight = (y = 0, long = 5000, fast = 4.6): Course => ({
  long,
  at: (now) => (now * fast) % long,
  spot: (s) => [((s % long) + long) % long, y],
});

export function paperShips() {
  /** What happened, in that order. */
  const told: unknown[][] = [];
  const [loose, walkers, guests]: [Loose[], Walker[], Guest[]] = [[], [], []];
  const [kerbs, sails, floaters]: [Kerb[], Rounder[], Rounder[]] = [[], [], []];
  const bodies: (Spot & { h: number; turned: number })[] = [];
  const land: (Spot & { r: number })[] = [];
  const courses = new Map<string, Course>();
  const [taken, gone, lines] = [new Set<string>(), new Set<string>(), new Set<number>()];
  /** Cars that the job of today needs, and those on a hook. */
  const [kept, held] = [new Set<Loose>(), new Set<Loose>()];
  const oil: Patch[] = [];
  const wet = (x: number, y: number) => !land.some((l) => between(l, { x, y }) < l.r);
  let made = 0;

  const flow = {
    ...{ time: 7, now: 7 },
    rounds: {
      taken: gone,
      // In the real one the other boats have a list of their own: see `floaters`.
      ships(now: number): Rounder[] {
        if (now !== flow.time) throw new Error("That is another clock");
        return sails.filter((r) => !gone.has(r.id));
      },
      courseOf: (id: string) => courses.get(id) ?? null,
      leave(r: Rounder) {
        told.push(["leaves its round", r.id]);
        gone.add(r.id);
      },
    },
    ferries: {
      taken: lines,
      /** Where each is at a moment: the test says so. */
      all: (now: number) => [...timetable].filter(([n]) => !lines.has(n)).map(([, at]) => at(now)),
      at(n: number, now: number): Sailing {
        const at = timetable.get(n);
        if (!at) throw new Error(`There is no ferry ${n}`);
        return at(now);
      },
    },
    people: {
      walkers,
      join(x: number, y: number, look: Look, _ring: undefined, far: number): Walker | null {
        told.push(["joins", look.kind.name, far]);
        return walker(x, y, { look, kind: look.kind, state: "walk" });
      },
      leave(w: Walker) {
        told.push(["leaves", w.id]);
        const at = walkers.indexOf(w);
        if (at >= 0) walkers.splice(at, 1);
      },
      alarm: (x: number, y: number, far: number) => told.push(["alarm", x, y, far]),
    },
  };
  const timetable = new Map<number, (now: number) => Sailing>();

  const walker = (x: number, y: number, more: Partial<Walker> = {}): Walker => {
    made++;
    const still = { vx: 0, vy: 0, v: 0, z: 0, vz: 0, low: 0, steps: 0, swings: 0, left: 0 };
    const own = { id: made, x, y, px: x, py: y, dx: 1, dy: 0, state: "walk", indoors: null };
    const none = { hurt: false, dazed: false, duty: false, hired: false, round: true };
    const w = { ...own, ...still, ...none, look: { dice: 0.25 }, ...more } as unknown as Walker;
    walkers.push(w);
    return w;
  };
  const free = (
    vehicle: Vehicle,
    colour: Rgb,
    dice: number,
    x: number,
    y: number,
    dir: number,
    from = "",
  ): Loose => {
    made++;
    const own = { id: made, from, colour, dice, h: 0, vh: 0, idle: 0, by: null };
    const more = { aboard: [], driven: true, fuse: Number.POSITIVE_INFINITY, next: 0.9 };
    const car = { ...parked(vehicle, x, y, dir), ...own, ...more } as unknown as Loose;
    loose.push(car);
    return car;
  };

  const mess = { stains: [] as (Spot & { h: number })[] };
  const finds = { all: [] as Drop[] };
  const shells = { pools: [] as (Spot & { h: number })[] };
  const stands = {
    ...{ taken, floating: [] as readonly Wall[] },
    took: (key: string, x: number, y: number) => void told.push(["took", key, x, y]),
    take(key: string, x: number, y: number) {
      if (taken.has(key)) return;
      taken.add(key);
      told.push(["take", key, x, y]);
    },
    /** As the real one: what comes back is what was gone. */
    gone(name: string, x: number, y: number) {
      told.push(["gone", name, x, y]);
      const [, kind, key] = /^back:(?:(field|ferry):)?(.*)$/.exec(name) ?? [];
      if (kind === "field") gone.delete(key ?? "");
      else if (kind === "ferry") lines.delete(Number(key));
      else taken.delete(key ?? "");
    },
    kerbsNear: (x: number, y: number) => kerbs.filter((k) => between(k, { x, y }) < BLOCK),
    vehicleAt: (k: Kerb) => vehicleOf(k.name ?? "merrow"),
  };
  const town = {
    ...{ now: 100, loose, guests, flow, mess, stands, lastBang: null },
    free,
    remove(car: Loose) {
      told.push(["remove", car.id]);
      const at = loose.indexOf(car);
      if (at >= 0) loose.splice(at, 1);
    },
    ground: { wet, at: (x: number, y: number) => ({ water: wet(x, y) }) },
    systems: {
      ...{ finds, shells },
      ragdolls: {
        /** Who lies there. The real one moves the arms and legs too. */
        rides(
          isOn: (x: number, y: number, h: number) => boolean,
          carry: (riders: Spot[]) => number,
        ): number {
          const own = bodies.filter((b) => isOn(b.x, b.y, b.h));
          const turned = carry(own);
          for (const b of own) b.turned += turned;
          return turned;
        },
      },
      desk: { policed: () => true },
      jobs: { keeps: (car: Loose) => kept.has(car) },
      oil: {
        all: oil,
        spill(x: number, y: number, wide: number, more: Partial<Patch> = {}): Patch {
          const own = { id: oil.length + 1, stamp: 0, x, y, wide, old: 0, lit: -1, burns: 50 };
          const patch = { ...own, by: null, ...more };
          oil.push(patch);
          return patch;
        },
        light: (x: number, y: number, reach: number, by: Guest | null) =>
          void told.push(["light", x, y, reach, by]),
      },
    },
    police: {
      clear: () => true,
      accuse: (who: Guest, heat: number) => void told.push(["accuse", who, heat]),
    },
    driverOf: (car: Loose) => guests.find((g) => g.hero.car === car) ?? null,
    tellsWhere: (car: Loose) => guests.some((g) => g.hero.car === car),
    cameFrom: (car: Loose, name: string) => car.from === name,
    isHeld: (car: Loose) => held.has(car),
    isOut: () => true,
    closest(x: number, y: number) {
      const all = guests.map((guest) => ({ guest, far: between(guest.focus(), { x, y }) }));
      return all.sort((p, q) => p.far - q.far)[0] ?? null;
    },
    floaters: (x: number, y: number) =>
      floaters.filter((r) => Math.abs(r.x - x) < ABOUT && Math.abs(r.y - y) < ABOUT),
    boards(k: Kerb) {
      told.push(["boards", k.key]);
      return free(stands.vehicleAt(k), [1, 2, 3], k.dice, k.x, k.y, Math.atan2(k.dy, k.dx), k.key);
    },
    offRound(r: Rounder) {
      told.push(["offRound", r.id]);
      return free(vehicleOf("ferrywell"), [1, 2, 3], r.dice, r.x, r.y, 0, `field:${r.id}`);
    },
    flash: (kind: string, x: number, y: number, size = 1) =>
      void told.push(["flash", kind, x, y, size]),
    show: (s: object) => void told.push(["show", s]),
    burst: (at: object, bang: object, by: Guest | null, car: Loose | null) =>
      void told.push(["burst", at, bang, by, car]),
    earn: (who: Guest, much: number, x: number, y: number) =>
      void told.push(["earn", who, much, x, y]),
    shootsAt: (from: Spot, at: Guest) => void told.push(["shoots", from.x, from.y, at]),
  };
  const real = town as unknown as Town;
  const ships = new Ships(real);
  const { crews, spills } = ships;
  Object.assign(town.systems, { ships });

  return {
    ...{ town: real, told, loose, walkers, guests, kerbs, sails, floaters, bodies, land, courses },
    ...{ taken, gone, lines, kept, held, oil, timetable, mess, finds, shells, stands, flow },
    ...{ ships, crews, spills, walker },
    boat: (name: string, x: number, y: number, dir = 0, from = "") =>
      free(vehicleOf(name), [200, 60, 50], 0.4, x, y, dir, from),
    /** A container ship that is there, with its deck. `dice`: which containers stand on it. */
    ship(x = 0, y = 0, dir = 0, dice = 0.4): { car: Loose; vessel: Vessel } {
      const car = free(vehicleOf(SHIP.name), [90, 40, 40], dice, x, y, dir, "field:s1");
      ships.begin();
      const vessel = ships.of(car);
      if (!vessel) throw new Error("It has no deck");
      return { car, vessel };
    },
    /** One on its round, that nobody is close to yet. */
    round(id: string, x: number, y: number, more: Partial<Rounder> = {}): Rounder {
      const own = { id, x, y, dx: 1, dy: 0, v: 4.6, dice: 0.4, tractor: null };
      const r: Rounder = { ...own, boat: "boxship", ...more };
      (r.boat === "boxship" ? sails : floaters).push(r);
      return r;
    },
    kerb(key: string, name: string, x: number, y: number, more: Partial<Kerb> = {}): Kerb {
      const own = { key, name, x, y, dx: 1, dy: 0, dice: 0.4, zone: "harbour", what: "car", h: 0 };
      const k = { ...own, ...more } as Kerb;
      kerbs.push(k);
      return k;
    },
    /** Somebody who plays. `more`: of what the town knows of them, and `hero`: of their body. */
    guest(x: number, y: number, hero: Partial<Hero> = {}, more: Partial<Guest> = {}): Guest {
      const still = { dx: 1, dy: 0, v: 0, steps: 0, down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0 };
      const body = { x, y, ...still, car: null, rides: null, swims: false, flails: false, ...hero };
      const plain = { shop: 0, away: false, gone: false, helpless: false, takes: () => false };
      const who = { hero: body, focus: () => body, ...plain, ...more } as unknown as Guest;
      guests.push(who);
      return who;
    },
    /** So many seconds later, without a step of anything. */
    waits(seconds: number) {
      town.now += seconds;
      flow.time += seconds;
      flow.now += seconds;
    },
    step() {
      town.now += STEP;
      flow.time += STEP;
      flow.now += STEP;
    },
  };
}
