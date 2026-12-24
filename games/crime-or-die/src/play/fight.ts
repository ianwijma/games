/**
 * What somebody has in their hands and what they do with it: which way a blow goes, when it lands, and on whom
 * or what. What that does to the town is in `town.ts`, and the weapons themselves are in `arms.ts`. No screen.
 */
import { inBox, STEP, turnTo } from "../drive/car";
import { type Arm, armOf, FLOORS, OWN } from "./arms";
import { APART } from "./height";
import { boxOfKerb } from "./nearby";
import { boxesOf, carOf } from "./town";
import type { Wish, World } from "./world";

/** How another player has to be for a blow to land on them. */
const STANDS = new Set(["stand", "walk", "run", "climb", "help"]);
/** How far to each side somebody looks for who to hit, in radians, when they do not aim. */
const AHEAD = 1.5;

export class Fight {
  /** What is in their hands, by its number in `ARMS`, and everything they could take instead. */
  armed = 0;
  readonly owns = new Set<number>(OWN);
  /** The blow they deal now: since how long, which way, and with which hand. */
  blow: { t: number; dir: number; side: 1 | -1; landed: boolean } | null = null;
  /** Goes up with every blow, up to 255 and then from 0 again: for who sees them from outside. */
  blows = 0;
  /** Seconds before they can hit again. */
  private rests = 0;

  constructor(private readonly me: World) {}

  get arm(): Arm {
    return armOf(this.armed);
  }
  /** Whether they could hit something from here. */
  get ready(): boolean {
    const { hero, vitals, away, machines, tending, climbPart } = this.me;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || hero.swims || away) return false;
    return vitals.condition === "up" && climbPart === null && !machines.run && !tending;
  }
  /** Takes something else in their hands. */
  take(number: number): boolean {
    if (!this.owns.has(number) || number === this.armed || carOf(this.me.hero)) return false;
    [this.armed, this.blow] = [number, null];
    return true;
  }
  /** What they would take next. */
  get next(): number {
    const all = [...this.owns].sort((a, b) => a - b);
    return all[(all.indexOf(this.armed) + 1) % all.length] as number;
  }

  /** One step of `STEP` seconds. */
  step(wish: Wish) {
    const { arm } = this;
    const { hero } = this.me;
    this.rests = Math.max(0, this.rests - STEP);
    if (!this.ready) {
      this.blow = null;
      return;
    }
    const aim = wish.aim ?? null;
    if (wish.fire && this.rests === 0) {
      this.blows = (this.blows + 1) & 255;
      // One hand after the other.
      const side = this.blows % 2 === 1 ? 1 : -1;
      this.blow = { t: 0, dir: aim ?? this.facing(), side, landed: false };
      this.rests = arm.every;
    }
    const { blow } = this;
    const dir = blow?.dir ?? aim;
    if (dir !== null) [hero.dx, hero.dy] = [Math.cos(dir), Math.sin(dir)];
    if (!blow) return;
    blow.t += STEP;
    if (!blow.landed && blow.t >= arm.lands) {
      blow.landed = true;
      this.land(blow.dir);
    }
    if (blow.t >= arm.every) this.blow = null;
  }

  /** Which way a blow goes when they do not aim: at who stands closest in front of them, or straight on. */
  private facing(): number {
    const { hero, flow } = this.me;
    const ahead = Math.atan2(hero.dy, hero.dx);
    let [best, least] = [ahead, this.arm.reach + 0.7];
    for (const w of flow.people.walkers) {
      if (w.state === "fly" || w.state === "lie" || Math.abs(w.low - hero.h) > APART) continue;
      const [dx, dy] = [w.x - hero.x, w.y - hero.y];
      const [far, to] = [Math.hypot(dx, dy), Math.atan2(dy, dx)];
      if (far < least && Math.abs(turnTo(ahead, to)) < AHEAD) [best, least] = [to, far];
    }
    return best;
  }

  /** The blow lands on whatever is there. */
  private land(dir: number) {
    const { arm, me } = this;
    const { hero, town, near, flow, friends } = me;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const [vx, vy] = [c * arm.push, s * arm.push];
    /** Metres to it when the blow goes there, or null. `size`: metres from its own middle to its side. */
    const reached = (o: { x: number; y: number }, h: number, size: number): number | null => {
      if (Math.abs(h - hero.h) > APART) return null;
      const [dx, dy] = [o.x - hero.x, o.y - hero.y];
      const far = Math.hypot(dx, dy);
      if (far - size >= arm.reach) return null;
      const wide = arm.wide + Math.atan2(size, Math.max(0.3, far));
      return Math.abs(turnTo(dir, Math.atan2(dy, dx))) < wide ? far : null;
    };
    /** Those it reaches, the closest first, and no more than it can take. */
    const among = <T extends { x: number; y: number }>(
      all: readonly T[],
      h: (o: T) => number,
      size = 0.3,
      most = arm.most,
    ): T[] =>
      all
        .map((o) => ({ o, far: reached(o, h(o), size) }))
        .filter((o): o is { o: T; far: number } => o.far !== null)
        .sort((a, b) => a.far - b.far)
        .slice(0, most)
        .map(({ o }) => o);

    const standing = flow.people.walkers.filter((w) => w.state !== "fly" && w.state !== "lie");
    const folk = among(standing, (w) => w.low);
    for (const w of folk) town.punch(w, arm.people, vx, vy, me);
    const mates = among(
      friends.filter((f) => STANDS.has(f.state) && f.shop === 0),
      (f) => f.h,
    );
    for (const f of mates) {
      town.strike(f.id, arm.player, vx, vy);
      town.flash("shout", f.x, f.y);
    }
    let hits = folk.length + mates.length;
    // Somebody in between catches it all.
    if (hits === 0) hits += this.beats(c, s);
    if (arm.breaks) {
      const loose = near.kerbs.filter((k) => k.what === "loose" && !k.pole);
      const things = among(loose, (k) => k.h);
      for (const k of things) town.smash(k, vx, vy);
      const wood = near.panels.filter((p) => !p.kind.heavy && p.kind.name !== "wire");
      const boards = among(wood, () => 0, 0.9, 1);
      for (const p of boards) town.tearDown(p.key, p.x, p.y, vx, vy, p.kind.name);
      const carts = among(near.carts, () => 0, 0.8, 1);
      for (const cart of carts) town.trample(cart, vx, vy);
      hits += things.length + boards.length + carts.length;
    }
    if (hits > 0) me.shake = Math.max(me.shake, arm.breaks ? 0.14 : 0.07);
  }

  /** Beats the car right in front of them. How many: one, or none. */
  private beats(c: number, s: number): number {
    const { arm, me } = this;
    const { hero, town, near, flow, loose } = me;
    const [x, y] = [hero.x + c * arm.reach * 0.75, hero.y + s * arm.reach * 0.75];
    const level = (h: number) => Math.abs(h - hero.h) <= APART;
    const parked = () => {
      const k = near.kerbs.find(
        (o) =>
          o.what === "car" &&
          level(o.h) &&
          Math.abs(o.x - x) + Math.abs(o.y - y) < 16 &&
          inBox(boxOfKerb(o, town.stands.vehicleAt(o)), x, y, 0.25),
      );
      return k ? town.unpark(k) : null;
    };
    const driven = () => {
      const b = flow.bodies.find(
        (o) =>
          o.vehicle !== undefined &&
          o.kind !== "tram" &&
          level(o.h) &&
          boxesOf(o).some((box) => inBox(box, x, y, 0.25)),
      );
      return b ? town.outOfTraffic(b) : null;
    };
    const car = loose.find((o) => level(o.h) && inBox(o, x, y, 0.25)) ?? parked() ?? driven();
    if (!car) return 0;
    town.dent(car, arm.car, c * arm.push, s * arm.push, me);
    return 1;
  }

  /** Another player hits them. */
  beaten(much: number, vx: number, vy: number) {
    const { me } = this;
    const { hero } = me;
    if (me.away || carOf(hero) || me.vitals.condition !== "up") return;
    if (much >= FLOORS) {
      me.knock(vx, vy);
      hero.down = 0.7;
    } else [hero.x, hero.y] = [hero.x + vx * 0.04, hero.y + vy * 0.04];
    me.shake = Math.max(me.shake, 0.2);
    me.town.splash(hero.x, hero.y, vx * 0.4, vy * 0.4, hero.h);
    me.hurt(much);
  }
}
