/**
 * The police helicopter (rows 327 and 328). It flies round a light on the street, and that light follows whoever is wanted
 * most. Whoever stands in the light is seen, unless something hangs over them. It never shoots. Enough bullets or a few
 * rockets bring it down. See docs/crime-or-die/police.md. At heat 6 one of the army comes instead, and that one does shoot
 * (feedback 231): see `gunship.ts`. No screen.
 */
import { inBox, speedOf } from "../drive/car";
import { isSoldier } from "./army";
import type { Branch } from "./branch";
import { carOf, type Guest } from "./guest";
import { DENTS, Gunship, HURTS, TOUCH } from "./gunship";
import { AIR, ARMY } from "./law";
import type { Loose } from "./loose";
import type { Police } from "./police";
import type { File } from "./policefile";
import type { Town } from "./town";

type Spot = { x: number; y: number };
/** What a page has to know of it. */
export interface Flying {
  x: number;
  y: number;
  /** Metres above the street, and where its nose points. */
  h: number;
  dir: number;
  /** The middle of its light on the street. */
  lx: number;
  ly: number;
  /** Whether it has somebody in its light now, and what is left of it, from 0 to 1. */
  sees: boolean;
  whole: number;
  /** It was hit too often, and comes down. */
  falls: boolean;
  /** It is one of the army, with a gun: what that does now, and the spot in the street where its bullets come down. */
  army: boolean;
  gun: "off" | "aims" | "fires";
  gx: number;
  gy: number;
}

/** How high it flies, in metres. Higher, and on foot it would be outside of the picture. */
export const HIGH = 9;
/** Metres from the middle of its light to the side. */
export const LIGHT = 7;
/** Metres per second of the helicopter, of its light after somebody, and of its light while it looks around. */
const [FLIES, FOLLOWS, SWEEPS] = [34, 24, 11];
/** Metres round the light that it flies: over somebody on foot, and over a car. And radians a second. */
const [ROUND, WIDE, TURNS] = [6, 11, 0.35];
/** Seconds from heat 4 until it is there, and until there is a new one: of the police, and of the army. */
const [FIRST, AGAIN, SOONER] = [2, 90, 45];
/** Which part of a blow gets through the armour of the one of the army. */
export const PLATED = 0.5;
/** Metres from where it comes, and where nobody sees it any more. */
const [FROM, AWAY] = [190, 170];
/** Seconds that it falls. */
const FALL = 1.7;
/** The explosion when it comes down, and what bringing it down pays. */
const CRASH = { wrecks: 6, pushes: 12, spreads: false, pays: 1000 };

const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * What the town has to do with a helicopter: where one is, what hits it, and what comes down from it. How it flies is below: that is a kind
 * of police, and only they have it, as `police.chopper`. A page has a class of its own of this one, that knows what it heard.
 */
export class Helicopters {
  /**
   * Nothing of it runs by itself: the police fly it, and everybody else calls it by name. So it has no line in the lists of
   * `play/systems.ts`. Only a type: there is no such field.
   */
  declare readonly step?: never;
  constructor(protected readonly town: Town) {}

  /** The one over the town, when there is one. */
  get flying(): Flying | null {
    return this.town.police.chopper.flying;
  }
  /** A bullet or a rocket hits it. */
  hit(much: number, by: Guest | null) {
    const { town } = this;
    const { chopper } = town.police;
    const { flying } = chopper;
    if (!flying || flying.falls) return;
    town.show({ kind: "glass", x: flying.x, y: flying.y, h: flying.h, size: 1 });
    chopper.hit(much, by);
  }
  /** A bullet out of that of the army comes down here (feedback 231). Whoever is on that spot feels it, player or not. */
  rains(x: number, y: number) {
    const { town } = this;
    const near = (o: Spot) => Math.hypot(o.x - x, o.y - y) < TOUCH;
    const cars = new Set<Loose>();
    for (const g of town.guests) {
      const { hero } = g;
      if (g.shop !== 0 || g.away || g.gone || town.covered(g, x, y, hero.h)) continue;
      const car = carOf(hero);
      if (!car) {
        if (near(hero)) g.mugged(HURTS, 0, 0, "army");
      } else if (inBox(car, x, y, 0.2)) cars.add(car);
    }
    for (const car of cars) {
      town.wears(car, DENTS);
      town.flash("glass", x, y);
    }
    for (const w of town.flow.people.walkers) {
      if (near(w) && !w.indoors && !isSoldier(w.kind.name)) town.punch(w, 50, 0, 0, null, true);
    }
  }
}

export class Chopper implements Branch {
  /** Null: there is none. */
  flying: Flying | null = null;
  private file: File | null = null;
  private health = 100;
  private vx = 0;
  private vy = 0;
  private angle = 0;
  /** Seconds it falls already, and who did that. */
  private down = 0;
  private by: Guest | null = null;
  /** When the next one can come. */
  private next = Number.NEGATIVE_INFINITY;
  private wanted = false;
  private gunship: Gunship;

  constructor(private readonly police: Police) {
    this.gunship = new Gunship(police);
  }

  /** Whether somebody is in its light, with nothing over their head. */
  sees(who: Guest): boolean {
    const { flying } = this;
    if (!flying || flying.falls || who.away || who.gone || this.police.hides(who)) return false;
    const { x, y, h } = who.hero;
    if (Math.hypot(x - flying.lx, y - flying.ly) > LIGHT) return false;
    // From up there it is only another car, or somebody else.
    return this.police.recognises(who) && !this.police.town.covered(who, x, y, h);
  }

  fly(files: readonly File[], dt: number) {
    const { police } = this;
    const [file = null] = files.filter((f) => f.heat >= AIR).sort((a, b) => b.heat - a.heat);
    if (file && !this.wanted) this.next = Math.max(this.next, police.now + FIRST);
    this.wanted = file !== null;
    if (!this.flying) {
      if (file && police.now >= this.next) this.comes(file);
      else return;
    }
    const own = this.flying as unknown as Flying;
    if (own.falls) {
      this.drops(own, dt);
      return;
    }
    // From heat 6 on that of the police leaves, and one of the army takes its place. The same the other way round.
    const after = file && own.army === file.heat >= ARMY ? file : null;
    this.file = after;
    if (after) this.lights(own, after, dt);
    this.moves(own, after ? this.round(own, after, dt) : this.home(own), dt);
    if (own.army) this.gunship.tick(own, after && own.sees ? after.who : null, dt);
    if (!after && police.alone(own, AWAY)) this.flying = null;
  }
  /** From somewhere behind them, where nobody looks. */
  private comes({ last, heat }: File) {
    this.angle = this.police.dice() * Math.PI * 2;
    const [x, y] = [last.x + Math.cos(this.angle) * FROM, last.y + Math.sin(this.angle) * FROM];
    const dir = this.angle + Math.PI;
    [this.vx, this.vy] = [Math.cos(dir) * FLIES, Math.sin(dir) * FLIES];
    [this.health, this.down, this.by] = [100, 0, null];
    const light = { lx: x, ly: y, sees: false };
    const gun = { army: heat >= ARMY, gun: "off", gx: x, gy: y } as const;
    this.gunship = new Gunship(this.police);
    this.flying = { x, y, h: HIGH, dir, ...light, whole: 1, falls: false, ...gun };
  }
  /** The light goes to who it is after, or looks around where they were last. */
  private lights(own: Flying, file: File, dt: number) {
    const { who, last, circle } = file;
    own.sees = this.sees(who);
    let [goal, fast]: [Spot, number] = [last, FOLLOWS];
    if (own.sees) goal = who.hero;
    else if (between({ x: own.lx, y: own.ly }, last) < 30 && file.hidden > 1) {
      // Back and forth, wider and wider.
      const { now } = this.police;
      const wide = Math.min((circle?.r ?? 60) * 0.5, 12 + file.hidden * 2.2);
      goal = { x: last.x + Math.cos(now * 0.45) * wide, y: last.y + Math.sin(now * 0.71) * wide };
      fast = SWEEPS;
    } else if (file.hidden > 1) fast = FLIES;
    const far = Math.hypot(goal.x - own.lx, goal.y - own.ly);
    const step = Math.min(far, fast * dt);
    if (far > 0.01) {
      own.lx += ((goal.x - own.lx) / far) * step;
      own.ly += ((goal.y - own.ly) / far) * step;
    }
  }
  /** Nobody is wanted that much any more, so it flies on until it is out of sight. */
  private home(own: Flying): Spot {
    own.sees = false;
    const [c, s] = [Math.cos(this.angle), Math.sin(this.angle)];
    [own.lx, own.ly] = [own.x + c * ROUND, own.y + s * ROUND];
    return { x: own.x + c * 90, y: own.y + s * 90 };
  }
  /** Where it has to be: on a circle round its light. */
  private round(own: Flying, { who }: File, dt: number): Spot {
    this.angle += TURNS * dt;
    const car = carOf(who.hero);
    const r = ROUND + (car ? Math.min(1, speedOf(car) / 15) * (WIDE - ROUND) : 0);
    return { x: own.lx + Math.cos(this.angle) * r, y: own.ly + Math.sin(this.angle) * r };
  }
  private moves(own: Flying, goal: Spot, dt: number) {
    const far = between(own, goal);
    const want = Math.min(FLIES, far * 1.6);
    const [wx, wy] =
      far > 0.1 ? [((goal.x - own.x) / far) * want, ((goal.y - own.y) / far) * want] : [0, 0];
    const soft = 1 - Math.exp(-dt * 2.2);
    this.vx += (wx - this.vx) * soft;
    this.vy += (wy - this.vy) * soft;
    [own.x, own.y] = [own.x + this.vx * dt, own.y + this.vy * dt];
    // Far away it looks where it flies, and close by at its light.
    const quick = Math.hypot(this.vx, this.vy) > 9;
    const [tx, ty] = quick ? [this.vx, this.vy] : [own.lx - own.x, own.ly - own.y];
    const to = Math.atan2(ty, tx);
    const turn = Math.atan2(Math.sin(to - own.dir), Math.cos(to - own.dir));
    own.dir += turn * (1 - Math.exp(-dt * 2.5));
  }

  // --- Coming down ---

  /** Bullets or a rocket hit it, `much` of the 100 it can take. */
  hit(much: number, by: Guest | null) {
    const { flying, police } = this;
    if (!flying || flying.falls) return;
    this.health -= much * (flying.army ? PLATED : 1);
    flying.whole = Math.max(0, this.health / 100);
    police.provoked(by);
    if (this.health > 0) return;
    Object.assign(flying, { falls: true, sees: false, gun: "off" });
    this.by = by;
    this.next = police.now + (flying.army ? SOONER : AGAIN);
    police.enraged(by);
  }
  /** Round and round, on the way it was going. */
  private drops(own: Flying, dt: number) {
    this.down += dt;
    own.dir += 7 * dt;
    own.h = Math.max(0, HIGH * (1 - (this.down / FALL) ** 2));
    [own.x, own.y] = [own.x + this.vx * dt * 0.8, own.y + this.vy * dt * 0.8];
    [own.lx, own.ly] = [own.x, own.y];
    if (this.down < FALL) return;
    this.flying = null;
    this.file = null;
    this.police.town.burst({ x: own.x, y: own.y, h: 0 }, CRASH, this.by, null);
  }
  /** Nobody is wanted any more. */
  rest() {
    [this.flying, this.file, this.wanted] = [null, null, false];
  }
  /** Whether it is after this one. */
  follows(who: Guest): boolean {
    return this.flying !== null && this.file?.who === who;
  }
}
