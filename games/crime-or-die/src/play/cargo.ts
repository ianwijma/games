/**
 * What a job for the whole group is about: sacks that somebody carries, puts in a car, loses on the way and brings. Every job
 * with something to carry has one of these. Also what takes time and hands, such as a door. See docs/crime-or-die/jobs.md. No
 * screen.
 */
import { inBox, speedOf } from "../drive/car";
import { carOf, type Guest } from "./guest";
import { TICK } from "./jobconsts";
import type { JobCrew } from "./jobdef";
import type { Does, JobSight } from "./jobsight";
import type { Loose } from "./loose";
import type { Town } from "./town";

export interface Spot {
  x: number;
  y: number;
}
export const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Metres from what lies on the ground in which somebody can take it. */
const PICKS = 1.9;
/** What fits in a car, and in something big. */
const [IN_CAR, IN_VAN] = [5, 99] as const;
/** Seconds between two that are unloaded, and metres per second in which that goes. */
const [UNLOADS, STILL] = [0.4, 2.5] as const;
/** What does not shut loses one in a bend that is so sharp, in radians a second, from this speed on. And not too often. */
const [SHARP, FAST, SPILLS] = [0.85, 8, 2.2] as const;
/** What lies there is gone after so many seconds with nobody around, and metres of that. */
const [GONE, AROUND] = [90, 60] as const;
/** Metres in which somebody hears what lies on the ground, and the most they hear of. */
const [NEAR, MOST] = [60, 24] as const;

/** What a job says about its sacks. */
export interface Haul {
  /** Where they have to go, and metres round that. Null: nowhere yet. */
  drop: (Spot & { wide: number }) | null;
  /** Nobody can put anything in this one. */
  isShut(car: Loose): boolean;
  /** With so many in it this one does not shut, so it loses some on the way. */
  leaks(car: Loose, n: number): boolean;
  /** Whether somebody can take one where they stand, that is not on the ground. `take`: and they do. */
  source(who: Guest, take: boolean): boolean;
}

export class Cargo {
  brought = 0;
  lost = 0;
  readonly carries = new Set<Guest>();
  readonly loads = new Map<Loose, number>();
  /** What lies on the ground, and since when nobody is around. */
  readonly ground: (Spot & { alone: number })[] = [];
  private unloads = 0;
  private spilled = Number.NEGATIVE_INFINITY;
  constructor(
    private readonly town: Town,
    private readonly jobs: JobCrew,
    private readonly haul: Haul,
  ) {}

  in(car: Loose): number {
    return this.loads.get(car) ?? 0;
  }
  /** Somebody has one, in their hands or in a car. */
  get moves(): boolean {
    return this.carries.size > 0 || this.loads.size > 0;
  }
  /** And how many. */
  get got(): number {
    return [...this.loads.values()].reduce((sum, n) => sum + n, this.carries.size);
  }

  // --- Every look ---

  tick() {
    this.spills();
    this.holds();
    this.delivers();
    this.fades();
  }
  /** Who carries something and cannot any more, drops it. Into a car it comes along. */
  private holds() {
    for (const g of [...this.carries]) {
      const { hero } = g;
      const car = carOf(hero);
      if (car && this.fits(car)) {
        this.carries.delete(g);
        this.put(car, 1);
      } else if (hero.swims || !isFree(this.town, g)) this.drops(g);
    }
    for (const [car, n] of [...this.loads]) {
      if (n > 0 && this.town.loose.includes(car) && car.damage < 100) continue;
      this.loads.delete(car);
      // With the car it is gone: burned, sunk, or sold with everything in it.
      this.lost += n;
    }
  }
  /** Whoever lets it lie long enough has lost it. */
  private fades() {
    for (const s of [...this.ground]) {
      const near = this.jobs.members.some((g) => between(g.hero, s) < AROUND);
      s.alone = near ? 0 : s.alone + TICK;
      if (s.alone < GONE) continue;
      this.ground.splice(this.ground.indexOf(s), 1);
      this.lost++;
    }
  }
  private spills() {
    const { town } = this;
    if (town.now - this.spilled < SPILLS) return;
    for (const [car, n] of this.loads) {
      if (speedOf(car) < FAST || Math.abs(car.spin) < SHARP || !this.haul.leaks(car, n)) continue;
      this.spilled = town.now;
      this.put(car, -1);
      this.falls(behind(car));
      return;
    }
  }
  /** One by one, where it has to be. */
  private delivers() {
    const { jobs, town } = this;
    const { drop } = this.haul;
    if (!drop || town.now < this.unloads) return;
    for (const g of this.carries) {
      if (between(g.hero, drop) > drop.wide + 1.5) continue;
      this.carries.delete(g);
      this.brings();
      return;
    }
    for (const car of this.loads.keys()) {
      if (between(car, drop) > drop.wide + 3.5 || speedOf(car) > STILL) continue;
      // Somebody has to have brought it here.
      if (!jobs.members.some((g) => between(g.hero, car) < 25)) continue;
      this.put(car, -1);
      this.brings();
      return;
    }
  }
  private brings() {
    this.unloads = this.town.now + UNLOADS;
    this.brought++;
    this.jobs.pays();
  }

  // --- By hand ---

  put(car: Loose, more: number) {
    const n = this.in(car) + more;
    if (n > 0) this.loads.set(car, n);
    else this.loads.delete(car);
  }
  falls({ x, y }: Spot) {
    this.ground.push({ x, y, alone: 0 });
  }
  /** What this one has in their hands falls. */
  drops(who: Guest) {
    if (this.carries.delete(who)) this.falls(who.hero);
  }
  private fits(car: Loose): boolean {
    if (this.haul.isShut(car) || car.damage >= 100 || this.town.police.has(car)) return false;
    // Whoever still sits at that wheel would drive off with it.
    if (car.driven && car.aboard.length > 0) return false;
    const big = car.long > 5.6 || car.vehicle.family === "van";
    return this.in(car) < (big ? IN_VAN : IN_CAR);
  }
  /** The car right beside somebody on foot: one that something still fits in, or `any`. */
  private beside({ hero }: Guest, any = false): Loose | null {
    const all = this.town.loose.filter(
      (c) => inBox(c, hero.x, hero.y, 1.5) && (any || this.fits(c)),
    );
    return all.sort((a, b) => between(a, hero) - between(b, hero))[0] ?? null;
  }
  private lying({ hero }: Guest) {
    const all = this.ground.filter((s) => between(s, hero) < PICKS);
    return all.sort((a, b) => between(a, hero) - between(b, hero))[0] ?? null;
  }
  /** What somebody can do with it where they stand. */
  can(g: Guest): Does {
    if (!isFree(this.town, g)) return "none";
    if (this.carries.has(g)) return this.beside(g) ? "load" : "put";
    return this.lying(g) || this.haul.source(g, false) ? "take" : "none";
  }
  does(who: Guest, what: Does) {
    if (this.can(who) !== what) return;
    if (what === "take") {
      const own = this.lying(who);
      if (own) this.ground.splice(this.ground.indexOf(own), 1);
      else if (!this.haul.source(who, true)) return;
      this.carries.add(who);
      return;
    }
    if (!this.carries.delete(who)) return;
    const car = what === "load" ? this.beside(who) : null;
    if (car) this.put(car, 1);
    else this.falls(who.hero);
  }

  // --- For the pages ---

  /** Where some of it is: in cars, but for `not`, and on the ground. */
  marks(not: Loose | null = null): JobSight["marks"] {
    const cars = [...this.loads.keys()].filter((c) => c !== not);
    return [...cars, ...this.ground].map(({ x, y }) => ["loot", x, y]);
  }
  sight(who: Guest): Pick<JobSight, "into" | "lies" | "can" | "carries" | "loaded"> {
    const { hero } = who;
    const can = this.can(who);
    const car = carOf(hero) ?? this.beside(who, true);
    return {
      can,
      into: can === "load" ? (this.beside(who)?.vehicle.label ?? null) : null,
      lies: this.ground
        .filter((s) => between(s, hero) < NEAR)
        .slice(0, MOST)
        .map(({ x, y }) => [x, y]),
      carries: this.carries.has(who),
      loaded: car ? this.in(car) : 0,
    };
  }
}

/** On their own feet, and able to do something. */
export function isFree(town: Town, who: Guest): boolean {
  const { hero, helpless, gone } = who;
  if (carOf(hero) || helpless || gone || hero.down > 0 || hero.z > 0.5) return false;
  return town.isOut(who);
}
/** Right behind a car, where its back door is. */
export function behind(car: Loose): Spot {
  const back = car.long / 2 + 0.7;
  return { x: car.x - Math.cos(car.dir) * back, y: car.y - Math.sin(car.dir) * back };
}

/** Something that takes time as long as somebody holds on, such as a door. With two it is twice as fast, not with more. */
export class Hold {
  /** How far it is, from 0 to 1. */
  part = 0;
  private readonly hands = new Set<Guest>();
  constructor(private readonly seconds: number) {}
  set(who: Guest, on: boolean) {
    if (on) this.hands.add(who);
    else this.hands.delete(who);
  }
  /** One look. `isThere`: whether somebody still stands where they can do it. True: it is done now. */
  tick(isThere: (who: Guest) => boolean): boolean {
    if (this.part >= 1) return false;
    const many = [...this.hands].filter(isThere).length;
    if (many === 0) return false;
    this.part = Math.min(1, this.part + (TICK / this.seconds) * Math.min(2, many));
    if (this.part < 1) return false;
    this.hands.clear();
    return true;
  }
}
