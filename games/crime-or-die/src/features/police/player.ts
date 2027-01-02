/**
 * In the hands of the police: cuffs, the way to a cell, and the officers in a station that see what they do, hold on to them or shoot. What
 * the police want and who they send: `rules.ts`. Where somebody wakes up after this, the cell and the prison, is in
 * `features/health/player.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import { hash, unit } from "../../map/num";
import { PISTOL } from "../../play/army";
import { chanceOf, crowdOf, FORCES, HOLD, RUNS, SLIPS, WAR } from "../../play/law";
import type { Loose } from "../../play/loose";
import { Part } from "../../play/part";
import type { World } from "../../play/world";
import { visitors } from "../../play/world/strangers";
import type { Company } from "../../shops/company";
import type { Inside } from "../../shops/inside";
import { GUN } from "../../shops/lawconsts";
import type { Point } from "../../shops/spots";
import type { Walker } from "../../traffic/walker";

/**
 * Officers who came into the shop or the station they are in, and are not upstairs or on the street over a safehouse (feedback
 * 257).
 */
export function raiders(me: World): Walker[] {
  const { inside, hall } = me;
  if (!inside && hall) return me.flow.people.walkers.filter((w) => hall.hosts(w));
  if (!inside || me.safe || (inside.unit.mall?.level ?? 0) !== 0) return [];
  return visitors(me, inside);
}

export class Caught extends Part {
  /** At the station, until they wake up in a cell. */
  arrested = false;
  givesIn = false;
  cuffed(car: Loose) {
    this.letsGo();
    Object.assign(this.me.hero, { car: null, rides: car, v: 0, z: 0, vz: 0 });
    [this.givesIn, this.me.law.cuffs] = [false, true];
  }
  freed() {
    const { hero } = this.me;
    const { rides } = hero;
    this.me.law.cuffs = false;
    if (!rides) return;
    const off = rides.wide / 2 + 0.7;
    const [x, y] = [rides.x - Math.sin(rides.dir) * off, rides.y + Math.cos(rides.dir) * off];
    Object.assign(hero, { rides: null, x, y, h: rides.h, v: 0 });
  }
  /** All they had on them is gone, and a moment later they are in a cell (rows 34 and 321). */
  jailed() {
    if (this.me.gone) return;
    const { hero, vitals } = this.me;
    if (hero.car) Object.assign(hero, { car: null, x: hero.car.x, y: hero.car.y });
    this.me.freed();
    this.letsGo();
    this.me.arrested = true;
    vitals.leave(true);
    this.me.lost = this.me.score;
    if (this.me.score > 0) this.me.town.lose(this.me.score);
    this.me.score = 0;
    this.me.bill = null;
    this.me.town.ends("arrest");
  }
  /** How far an officer in a station has them, from 0 to 1. Who is in there only this page knows. */
  grab = 0;
  private looks = 0;
  /** They stand in a station of a city that has police. */
  private get guarded(): Inside | null {
    const { inside, town } = this.me;
    return inside?.unit.mall?.civic?.site.what === "police" && town.systems.desk.policed()
      ? inside
      : null;
  }
  /**
   * Something the police in a station do not like (row 322): `person` is who they hit, or null when they take something or
   * shoot. Only when an officer sees it, or is the one who was hit.
   */
  offends(place: Company, person: number | null, loud = false) {
    const { inside } = this.me;
    // A platform has people too, but nobody who guards it.
    if (!inside || inside !== place) return;
    this.me.security.offends(inside, person, loud);
    if (this.guarded !== inside || this.me.held) return;
    const { x, y } = this.me.hero;
    const seen = inside.alert(inside.toRoom(x, y), loud);
    const works = person !== null && inside.people[person]?.duty?.crew.works === true;
    if (seen > 0 || works) this.me.town.systems.desk.suspects(this.me, 2);
  }
  /** Officers in there go after who the police want, and hold on to them when they can. */
  dodges() {
    const inside = this.me.held ? null : this.guarded;
    if (!inside) {
      this.me.grab = 0;
      return;
    }
    const at = inside.toRoom(this.me.hero.x, this.me.hero.y);
    this.looks -= STEP;
    if (this.me.heat > 0 && this.looks <= 0) {
      this.looks = 0.5;
      inside.alert(at);
    }
    if (this.me.heat >= WAR) {
      this.me.grab = 0;
      this.underFire(inside, at);
      return;
    }
    inside.lowers();
    const firm = this.me.hero.v > RUNS ? SLIPS : 1;
    const more = inside.holdsOn(at) ? (STEP / HOLD.stands) * firm : -STEP / 0.7;
    this.me.grab = Math.max(0, this.me.grab + more);
    if (this.me.grab < 1) return;
    this.me.grab = 0;
    inside.calm();
    this.me.town.systems.desk.caught(this.me);
    this.me.jailed();
  }
  /** How many shots that were already, for the dice. */
  private shots = 0;
  /** The officers in there shoot, as well and as often as those on the street. Only this page knows where they stand. */
  private underFire(inside: Inside, at: Point) {
    const { hero, town } = this.me;
    const strength = town.systems.desk.forces();
    if (strength === "off") return;
    const { aims, guns } = FORCES[strength];
    const now = inside.shoots(at, STEP);
    if (now.length === 0) return;
    // All of them shoot, and the more there are the less each of them hits.
    const crowd = crowdOf(inside.people.filter((p) => (p.duty?.aims ?? 0) > 0).length, guns);
    for (const p of now) {
      const [x, y] = inside.toMap(p.a, p.b);
      const [dx, dy] = [hero.x - x, hero.y - y];
      const far = Math.hypot(dx, dy);
      const [a, b] = [0, 1].map((k) => unit(hash(this.shots, k, 13, 97))) as [number, number];
      this.shots++;
      // The first one of each of them always goes past: that is the warning (row 325).
      const warns = p.duty?.warned === false;
      if (p.duty) p.duty.warned = true;
      const hits = !warns && a < chanceOf(aims * crowd, far, hero.v, false);
      const off = hits ? 0 : (b < 0.5 ? -1 : 1) * Math.atan2(0.8 + b * 1.8, Math.max(2, far));
      const dir = Math.atan2(dy, dx) + off;
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      this.me.fight.seen({ x: x + c * 0.6, y: y + s * 0.6, h: hero.h, dir }, PISTOL);
      if (hits) this.me.fight.beaten(GUN.hurts, c * GUN.push, s * GUN.push, "police");
    }
  }
  /** Whatever they were busy with. */
  private letsGo() {
    this.me.machines.stop();
    this.me.hideout.forgets();
    [this.me.climbs.climbing, this.me.climbs.above, this.me.tending, this.me.inBed] = [
      null,
      0,
      null,
      null,
    ];
  }
}
