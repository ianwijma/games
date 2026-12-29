/**
 * The container ships of a town. Far away one is only a picture on its round (`traffic/rounds.ts`). When somebody comes close
 * it becomes a real one: it keeps its course by itself, carries everybody on its deck, and somebody can take the wheel. See
 * docs/crime-or-die/ships.md. No screen.
 */
import { HANDS_OFF, parked, type Steering, turnTo } from "../drive/car";
import { colourOf, isBoat, ON_ROUND, vehicleOf } from "../drive/vehicles";
import { CRAFT, RAMP, rampsOf, type Sailing } from "../traffic/ferries";
import type { Course, Rounder } from "../traffic/rounds";
import { gateAt, planOf } from "./decks";
import type { Ramp } from "./height";
import type { Wall } from "./nearby";
import { isBroken } from "./shipwreck";
import { isSinking } from "./sinking";
import type { Loose, Town } from "./town";
import { boardsAt, deckFor, isShip, type Rider, SHIP, STILL, Vessel } from "./vessel";

/** Metres from a player at which one becomes real, and at which it goes back to its round when nobody needs it any more. */
const [WAKES, SLEEPS] = [190, 430] as const;
/** Seconds between two looks at which ones are close. */
const EVERY = 0.5;
/** Metres ahead on its course that it steers for, and metres per second that it sails there. */
const [AHEAD, CRUISES] = [95, 4.6] as const;
/** Nobody can stand on it any more: it broke in two, or it goes down. */
const isLost = (car: Loose): boolean => (isShip(car) ? isBroken(car) : isSinking(car));
/** The name of a round in the list of what is gone: see `Stands.gone`. */
const nameOf = (r: Pick<Rounder, "id">) => `field:${r.id}`;

/** One that keeps its course by itself, until somebody takes the wheel. */
interface Sails {
  course: Course;
  /** How far along it is, in metres. */
  s: number;
  /** Metres ahead that it steers for, and metres per second. */
  ahead: number;
  v: number;
}

/** A way on board: where they come down, how high that is, and the boat itself. */
export interface Way {
  x: number;
  y: number;
  h: number;
  label: string;
  /** Just over the side, and not up a ladder. */
  low: boolean;
  get: () => Loose;
}
/** A ferry on its timetable: a deck like the others, with a gate and a ramp at both ends. */
interface Crossing {
  vessel: Vessel;
  /** That of the first landing first. How far its ramp is down: from 0 to 1. */
  gates: readonly [Wall, Wall];
  ramps: readonly [Ramp, Ramp];
  down: readonly [number, number];
}
const newCrossing = (): Crossing => {
  const { long: l, deck: z } = CRAFT;
  const gate = (end: 1 | -1): Wall => {
    const { long, wide } = gateAt(end);
    return { x: 0, y: 0, dir: 0, long, wide, ...STILL, h: z };
  };
  const flat = { x: 0, y: 0, dx: 1, dy: 0, half: RAMP.half };
  return {
    vessel: new Vessel({ ...parked(vehicleOf(CRAFT.name), 0, 0, 0), dice: 0 }),
    gates: [gate(-1), gate(1)],
    // Up from the concrete to the deck, and down from there at the other end.
    ramps: [
      { ...flat, a0: -l / 2 - RAMP.long, a1: -l / 2, z0: 0, z1: z },
      { ...flat, a0: l / 2, a1: l / 2 + RAMP.long, z0: z, z1: 0 },
    ],
    down: [0, 0],
  };
};
const ENDS = [-1, 1] as const;
/** From here on a ramp lies on the concrete, and somebody can drive over it. */
const LOW = 0.9;
export class Ships {
  private readonly crossings: Crossing[] = [];
  /**
   * The moment of this step, for where the ferries are. The clock of the traffic only moves on once for all the steps of a picture, and
   * in that time a ferry goes half a metre. Null: by the clock of the traffic.
   */
  clock: number | null = null;
  private readonly vessels = new Map<Loose, Vessel>();
  private readonly sails = new Map<Loose, Sails>();
  /** Those that came off their round, whoever steers them now. */
  private readonly woken = new Set<Loose>();
  private looks = 0;

  constructor(private readonly town: Town) {}

  get all(): Vessel[] {
    return [...this.vessels.values()];
  }
  of(car: Loose): Vessel | null {
    return this.vessels.get(car) ?? null;
  }
  /** Those and the ferries: every deck that carries somebody. */
  get decks(): Vessel[] {
    return [...this.vessels.values(), ...this.crossings.map((c) => c.vessel)];
  }
  /** The ferry whose deck that is on, and what it does now. */
  ferryUnder({ x, y, h }: { x: number; y: number; h: number }): Sailing | null {
    const on = this.under(x, y, h);
    const n = on ? this.crossings.findIndex((c) => c.vessel === on) : -1;
    const { ferries, time } = this.town.flow;
    return n < 0 ? null : ferries.at(n, this.clock ?? time);
  }
  /** What you can stand and drive on: those decks, and the ramps of ferries that are down. */
  get floors(): Ramp[] {
    const ramps = this.crossings.flatMap(({ ramps: both, down }) =>
      both.filter((_, k) => (down[k] ?? 0) >= LOW),
    );
    return [...this.decks.map((v) => v.deck), ...ramps];
  }
  /** Puts every ferry where its timetable says it is now. */
  private crosses() {
    const { ferries, time } = this.town.flow;
    for (const s of ferries.all(this.clock ?? time)) {
      const own = this.crossings[s.n] ?? newCrossing();
      this.crossings[s.n] = own;
      const { vessel, gates, ramps } = own;
      const [dx, dy] = [Math.cos(s.dir), Math.sin(s.dir)];
      Object.assign(vessel.car, { x: s.x, y: s.y, dir: s.dir, vx: dx * s.v, vy: dy * s.v });
      vessel.follow();
      own.down = rampsOf(s);
      for (const [k, end] of ENDS.entries()) {
        const { a, b } = gateAt(end);
        const [x, y] = vessel.toMap(a, b);
        Object.assign(gates[k] as Wall, { x, y, dir: s.dir });
        Object.assign(ramps[k] as Ramp, { x: s.x, y: s.y, dx, dy });
      }
    }
  }
  /** Whether that is the edge between a ferry and the concrete, below a ramp that is down. */
  private overEdge({ vessel, down }: Crossing, x: number, y: number): boolean {
    const [a, b] = vessel.toShip(x, y);
    const end = a < 0 ? 0 : 1;
    const out = Math.abs(a) - CRAFT.long / 2;
    return (down[end] ?? 0) >= LOW && out >= 0 && out < 2 && Math.abs(b) < RAMP.half;
  }
  /** The round that it came from. */
  courseOf(car: Loose): Course | null {
    return this.town.flow.rounds.courseOf(car.from.slice("field:".length));
  }
  private readonly bumps = new Map<Loose, number>();
  /** It ran into the shore, a quay or another ship, so hard in metres per second. */
  bumped(car: Loose, hard: number) {
    this.bumps.set(car, Math.max(this.bumps.get(car) ?? 0, hard));
  }
  /** The hardest bump since somebody asked last. */
  bumpOf(car: Loose): number {
    const hard = this.bumps.get(car) ?? 0;
    this.bumps.delete(car);
    return hard;
  }
  /** The ship whose deck lies under that spot, for who is as high as that deck. */
  under(x: number, y: number, h: number): Vessel | null {
    if (h < 0.2) return null;
    for (const v of this.vessels.values()) if (v.carries(h) && v.holds(x, y)) return v;
    for (const c of this.crossings) {
      if (c.vessel.carries(h) && (c.vessel.holds(x, y) || this.overEdge(c, x, y))) return c.vessel;
    }
    return null;
  }
  /**
   * How somebody beside one gets on board, and which one that is: up the ladder of a container ship, or over the side of a boat with a
   * low deck. That one can still lie at its pier, or sail its round: then it becomes a real one first. `swims`: only out of the water
   * or a boat somebody gets to a ladder.
   */
  ladder(x: number, y: number, swims = true, but: Loose | null = null): Way | null {
    for (const v of this.vessels.values()) {
      const car = v.car as Loose;
      if (car === but || (v.plan.ladder && !swims)) continue;
      const at = v.ladder(x, y);
      const { deck: h, ladder } = v.plan;
      const { label } = car.vehicle;
      if (at) return { ...at, h, label, low: ladder === null, get: () => car };
    }
    const { town } = this;
    const { stands } = town;
    for (const k of stands.kerbsNear(x, y)) {
      if (k.what !== "car" || !k.name || stands.taken.has(k.key)) continue;
      const vehicle = stands.vehicleAt(k);
      const plan = planOf(vehicle);
      const at = plan && boardsAt(plan, { x: k.x, y: k.y, dir: Math.atan2(k.dy, k.dx) }, x, y);
      if (!at) continue;
      const own = { x: at[0], y: at[1], h: plan.deck, label: vehicle.label, low: true };
      return { ...own, get: () => town.boards(k) };
    }
    for (const r of town.floaters(x, y)) {
      const vehicle = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
      const plan = planOf(vehicle);
      const at = plan && boardsAt(plan, { x: r.x, y: r.y, dir: Math.atan2(r.dy, r.dx) }, x, y);
      if (!at) continue;
      const own = { x: at[0], y: at[1], h: plan.deck, label: vehicle.label, low: true };
      return { ...own, get: () => town.offRound(r) };
    }
    return null;
  }

  /** Before anybody moves: every ship that is there, with its deck and its walls where it is now. */
  begin() {
    const { town, vessels } = this;
    for (const [car, v] of vessels) {
      // Then it carries nobody any more, and the blood on it goes down with it.
      if (isLost(car)) {
        const { stains } = town.mess;
        const left = stains.filter((o) => !v.carries(o.h) || !v.holds(o.x, o.y, 1));
        stains.splice(0, stains.length, ...left);
      }
      if (isLost(car) || !town.loose.includes(car)) vessels.delete(car);
    }
    for (const car of town.loose) {
      if (vessels.has(car) || !deckFor(car.vehicle) || isLost(car)) continue;
      vessels.set(car, new Vessel(car));
    }
    for (const v of vessels.values()) v.follow();
    // Off a ship that burns they can jump anywhere: its railing is the first thing that goes.
    const wallsOf = (v: Vessel) => (town.spills.burnsFor(v.car as Loose) < 0 ? v.walls : v.inner);
    this.crosses();
    town.stands.floating = [
      ...this.all.flatMap(wallsOf),
      ...this.crossings.flatMap(({ vessel, gates, down }) => [
        ...vessel.walls,
        ...gates.filter((_, k) => (down[k] ?? 0) < LOW),
      ]),
    ];
  }

  // --- Only on the device of the owner ---

  /** One step: which ones are close, and whoever stands on deck without playing goes along. */
  step(dt: number) {
    this.looks -= dt;
    if (this.looks <= 0) {
      this.looks = EVERY;
      this.wakes();
      this.goBack();
    }
    const { flow, supplies } = this.town;
    this.drags(flow.people.walkers, supplies.bags);
  }
  /**
   * What is on a deck goes along with it: people who do not play, bags, and blood. Whoever plays does that by themselves,
   * on their own page: see `World.carried`.
   */
  drags(
    walkers: readonly (Rider & { low: number })[] = [],
    bags: readonly (Rider & { h: number })[] = [],
  ) {
    const { decks, town } = this;
    if (decks.length === 0) return;
    const { stains } = town.mess;
    for (const v of decks) {
      // Whoever drives or sails says themselves where they are.
      const cars = town.loose.filter(
        (o) =>
          o !== v.car && !isBoat(o) && !town.tellsWhere(o) && v.carries(o.h) && v.held(o.x, o.y),
      );
      const own: Rider[] = [
        ...walkers.filter((w) => v.carries(w.low) && v.held(w.x, w.y)),
        ...[...bags, ...stains].filter((o) => v.carries(o.h) && v.held(o.x, o.y)),
        ...cars,
      ];
      const turned = v.carry(own);
      const [c, s] = [Math.cos(turned), Math.sin(turned)];
      for (const r of own) {
        const { dx, dy } = r;
        if (dx !== undefined && dy !== undefined) [r.dx, r.dy] = [dx * c - dy * s, dx * s + dy * c];
      }
      for (const o of cars) {
        o.dir += turned;
        [o.vx, o.vy] = [o.vx * c - o.vy * s, o.vx * s + o.vy * c];
      }
    }
  }
  private wakes() {
    const { town } = this;
    const { rounds, time } = town.flow;
    for (const r of rounds.ships(time)) {
      if (town.guests.some(({ hero }) => Math.hypot(hero.x - r.x, hero.y - r.y) < WAKES)) {
        this.wake(r);
      }
    }
  }
  /** From now on it is a real one. */
  wake(r: Rounder): Loose | null {
    const { town } = this;
    const { rounds, time } = town.flow;
    const course = rounds.courseOf(r.id);
    if (!course || rounds.taken.has(r.id)) return null;
    rounds.leave(r);
    town.stands.took?.(nameOf(r), r.x, r.y);
    const vehicle = vehicleOf(SHIP.name);
    const dir = Math.atan2(r.dy, r.dx);
    const car = town.free(vehicle, colourOf(vehicle, r.dice), r.dice, r.x, r.y, dir, nameOf(r));
    Object.assign(car, { vx: r.dx * r.v, vy: r.dy * r.v, driven: false, aboard: [] });
    this.sails.set(car, { course, s: course.at(time), ahead: AHEAD, v: CRUISES });
    this.woken.add(car);
    this.vessels.set(car, new Vessel(car));
    return car;
  }
  /** A smaller boat that just came off its round. It goes on along it, as long as nobody takes the wheel. */
  sailsOn(car: Loose, r: Rounder) {
    const { rounds, time } = this.town.flow;
    const course = rounds.courseOf(r.id);
    if (!course) return;
    const ahead = Math.max(16, car.long * 0.9);
    this.sails.set(car, { course, s: course.at(time), ahead, v: r.v });
    this.woken.add(car);
  }
  /**
   * Nobody is close to it any more, whoever steered it there: then it is gone, and on its round there is a ship again. Not
   * while a job needs it.
   */
  private goBack() {
    const { town, sails, woken } = this;
    for (const car of [...woken]) {
      const isThere = town.loose.includes(car);
      const far = town.closest(car.x, car.y)?.far ?? Number.POSITIVE_INFINITY;
      if (isThere && (far < SLEEPS || town.driverOf(car) || town.jobs.keeps(car))) continue;
      // Nobody has to see how one that sank is on its round again.
      if (!isThere && (!isShip(car) || isBroken(car)) && far < SLEEPS) continue;
      if (isThere) town.remove(car);
      woken.delete(car);
      sails.delete(car);
      town.stands.gone(`back:${car.from}`, car.x, car.y);
    }
  }

  /** It keeps its course by itself. */
  has(car: Loose): boolean {
    return this.sails.has(car);
  }
  /** Somebody has the wheel, so nobody else does. */
  letGo(car: Loose) {
    this.sails.delete(car);
  }
  /** Along its round: to a spot a bit ahead, at its own pace. */
  wishOf(car: Loose): Steering {
    const own = this.sails.get(car);
    if (!own) return HANDS_OFF;
    const { course } = own;
    // As far as it came: the closest of a few metres further on.
    for (let k = 0; k < 6; k++) {
      const [ax, ay] = course.spot(own.s);
      const [bx, by] = course.spot(own.s + 2);
      if (Math.hypot(bx - car.x, by - car.y) >= Math.hypot(ax - car.x, ay - car.y)) break;
      own.s = (own.s + 2) % course.long;
    }
    const [x, y] = course.spot(own.s + own.ahead);
    const off = turnTo(car.dir, Math.atan2(y - car.y, x - car.x));
    const v = car.vx * Math.cos(car.dir) + car.vy * Math.sin(car.dir);
    if (!isShip(car)) {
      const turn = Math.max(-1, Math.min(1, off * 2.4 - car.spin * 0.7));
      return { ...HANDS_OFF, gas: Math.max(0, Math.min(1, (own.v - v) * 0.6)), turn };
    }
    const turn = Math.max(-1, Math.min(1, off * 3 - car.spin * 12));
    return { ...HANDS_OFF, gas: v < own.v ? 1 : 0, turn };
  }
}
