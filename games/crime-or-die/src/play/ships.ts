/**
 * The container ships of a town. Far away one is only a picture on its round (`traffic/rounds.ts`). When somebody comes close
 * it becomes a real one: it keeps its course by itself, carries everybody on its deck, and somebody can take the wheel. See
 * docs/crime-or-die/ships.md. No screen.
 */
import { HANDS_OFF, type Steering, turnTo } from "../drive/car";
import { colourOf, vehicleOf } from "../drive/vehicles";
import type { Course, Rounder } from "../traffic/rounds";
import { isBroken } from "./shipwreck";
import type { Loose, Town } from "./town";
import { isShip, type Rider, SHIP, Vessel } from "./vessel";

/** Metres from a player at which one becomes real, and at which it goes back to its round when nobody needs it any more. */
const [WAKES, SLEEPS] = [190, 430] as const;
/** Seconds between two looks at which ones are close. */
const EVERY = 0.5;
/** Metres ahead on its course that it steers for, and metres per second that it sails there. */
const [AHEAD, CRUISES] = [95, 4.6] as const;
/** As high as the deck of a ship. */
const onDeck = (h: number): boolean => Math.abs(h - SHIP.deck) < 1.5;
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

export class Ships {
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
    if (h < SHIP.deck - 1.5 || h > SHIP.deck + 2) return null;
    return this.all.find((v) => v.holds(x, y)) ?? null;
  }
  /** The ladder that somebody in the water or in a boat can grab. */
  ladder(x: number, y: number): { x: number; y: number } | null {
    for (const v of this.vessels.values()) {
      const at = v.ladder(x, y);
      if (at) return at;
    }
    return null;
  }

  /** Before anybody moves: every ship that is there, with its deck and its walls where it is now. */
  begin() {
    const { town, vessels } = this;
    for (const [car, v] of vessels) {
      // In two parts it carries nobody any more, and the blood on it goes down with it.
      if (isBroken(car)) {
        const { stains } = town.mess;
        const left = stains.filter((o) => !onDeck(o.h) || !v.holds(o.x, o.y, 1));
        stains.splice(0, stains.length, ...left);
      }
      if (isBroken(car) || !town.loose.includes(car)) vessels.delete(car);
    }
    for (const car of town.loose) {
      if (isShip(car) && !vessels.has(car) && !isBroken(car)) vessels.set(car, new Vessel(car));
    }
    for (const v of vessels.values()) v.follow();
    // Off a ship that burns they can jump anywhere: its railing is the first thing that goes.
    const wallsOf = (v: Vessel) => (town.spills.burnsFor(v.car as Loose) < 0 ? v.walls : v.inner);
    town.stands.floating = vessels.size > 0 ? this.all.flatMap(wallsOf) : [];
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
    this.drags([
      ...flow.people.walkers.filter((w) => onDeck(w.low)),
      ...supplies.bags.filter((o) => onDeck(o.h)),
    ]);
  }
  /**
   * What is on a deck goes along with it: people who do not play, bags, and blood. Whoever plays does that by themselves,
   * on their own page: see `World.carried`.
   */
  drags(more: readonly Rider[] = []) {
    if (this.vessels.size === 0) return;
    const all = [...more, ...this.town.mess.stains.filter((o) => onDeck(o.h))];
    for (const v of this.vessels.values()) {
      const own = all.filter((r) => v.held(r.x, r.y));
      const turned = v.carry(own);
      const [c, s] = [Math.cos(turned), Math.sin(turned)];
      for (const r of own) {
        const { dx, dy } = r;
        if (dx !== undefined && dy !== undefined) [r.dx, r.dy] = [dx * c - dy * s, dx * s + dy * c];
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
