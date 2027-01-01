/**
 * Who is there to hit for somebody who fights, on the street, in a shop, in a station and through a window, and whom they mean: who stands in
 * front of them when they do not aim, and who is closest to where a thumb points. Nothing in here changes anything. No screen.
 */
import { turnTo } from "../../drive/car";
import type { Friend } from "../../people/health";
import type { Company } from "../../shops/company";
import type { Walker } from "../../traffic/walker";
import { carOf } from "../guest";
import { APART } from "../height";
import { endOf } from "../shots";
import { isAtStreet, leaves } from "../ways";
import type { Fight } from "../fight";

/**
 * How another player has to be for a blow to land on them. "inside" and "gown" are on their feet in a building, and
 * "station" is that on a platform or its stairs.
 */
const STANDS = new Set(["stand", "walk", "run", "climb", "help", "inside", "gown", "station"]);
/** Somebody who does not play: on the street, or in a shop by their number there. */
export interface Somebody {
  x: number;
  y: number;
  h: number;
  walker?: Walker;
  person?: number;
  /** The shop they are in, when whoever hits them is not in there. */
  place?: Company;
}
/** How far to each side somebody looks for who to hit, in radians, when they do not aim. */
const AHEAD = 1.5;

  /** The other players that something can land on. Never who sits in the same car: that counts as one (row 99). */
  export function mates(fight: Fight): Friend[] {
    const { friends, shop, town, safe } = fight.me;
    if (!town.friendlyFire || safe) return [];
    return friends.filter((f) => STANDS.has(f.state) && f.shop === shop);
  }
  /** Those and the ones on the other side of a window: for what flies (feedback 344 and 345). */
  export function rivals(fight: Fight): Friend[] {
    const { friends, inside, hole, hall, town } = fight.me;
    const other = inside ? 0 : hall ? null : (hole?.id ?? null);
    const { mates } = fight;
    if (other === null || !town.friendlyFire || fight.me.safe) return mates;
    return [...mates, ...friends.filter((f) => STANDS.has(f.state) && f.shop === other)];
  }
  /** Everybody on the street whom they see through a window or the door of the shop they are in, for a gun. */
  export function outdoors(fight: Fight): Somebody[] {
    const { inside, flow, hero, town } = fight.me;
    const { gun, reach } = fight.arm;
    if (!inside || !gun || !isAtStreet(inside.unit)) return [];
    return flow.people.walkers.flatMap((walker): Somebody[] => {
      const { state, x, y, low, indoors } = walker;
      const far = Math.hypot(x - hero.x, y - hero.y);
      if (indoors || state === "fly" || state === "lie" || far > reach) return [];
      const line = { x: hero.x, y: hero.y, h: hero.h, dir: Math.atan2(y - hero.y, x - hero.x) };
      if (leaves(town.stands, inside.unit, line, far) === null) return [];
      return [{ x, y, h: low, walker }];
    });
  }
  /** Metres from their middle to where their own car ends that way. On their feet: none. */
  export function rim(fight: Fight, dir: number): number {
    const car = carOf(fight.me.hero);
    return car ? endOf(car, dir) : 0;
  }
  /** Everybody on their feet who does not play: on the street, or in the shop or the station they are in. */
  export function folk(fight: Fight): Somebody[] {
    const { company, flow, hole } = fight.me;
    const within = (place: Company, more: Pick<Somebody, "place"> = {}) =>
      place.people.flatMap((p, person): Somebody[] => {
        if (p.down > 0) return [];
        const [x, y] = place.toMap(p.a, p.b);
        return [{ x, y, h: place.heightOf(p), person, ...more }];
      });
    const onFeet = (walker: Walker): Somebody[] => {
      const { state, x, y, low } = walker;
      return state === "fly" || state === "lie" ? [] : [{ x, y, h: low, walker }];
    };
    if (company) return [...within(company), ...fight.me.raiders.flatMap(onFeet)];
    const out = flow.people.walkers.flatMap(onFeet);
    return hole ? [...out, ...within(hole, { place: hole })] : out;
  }
  /** Everybody who stands on this floor, and how far away and which way that is. */
  export function targets(fight: Fight, reach: number): { far: number; to: number }[] {
    const { hero } = fight.me;
    const { flying } = fight.me.town.systems.helicopters;
    // Whoever aims at the helicopter with a thumb gets some help too.
    const { gun, mounted } = fight.arm;
    const air = flying && !flying.falls && !fight.me.company && gun && !mounted ? [flying] : [];
    const up = air.map(({ x, y }) => ({ x, y, h: hero.h }));
    const all = [...fight.folk, ...fight.outdoors, ...fight.mates, ...up];
    return all.flatMap(({ x, y, h }) => {
      const [dx, dy] = [x - hero.x, y - hero.y];
      const [far, to] = [Math.hypot(dx, dy), Math.atan2(dy, dx)];
      return far < reach + fight.rim(to) && Math.abs(h - hero.h) <= APART ? [{ far, to }] : [];
    });
  }
  /** Which way a blow goes when they do not aim: at who stands closest in front of them, or straight on. */
  export function facing(fight: Fight): number {
    const { hero } = fight.me;
    const { gun, reach } = fight.arm;
    const ahead = Math.atan2(hero.dy, hero.dx);
    // Out of a car they shoot to every side.
    const wide = carOf(hero) ? Math.PI : gun ? AHEAD / 2 : AHEAD;
    // Whoever is just out of reach for a fist is worth turning to as well.
    const [best] = fight.targets(gun ? reach : reach + 0.7)
      .filter((t) => Math.abs(turnTo(ahead, t.to)) <= wide)
      .sort((a, b) => a.far - b.far);
    return best?.to ?? ahead;
  }
  /** Bends to whoever is closest to where they aim, when that is only a little off. */
  export function helped(fight: Fight, aim: number): number {
    const { reach, wide } = fight.arm;
    const off = (t: { to: number }) => Math.abs(turnTo(aim, t.to));
    const [best] = fight.targets(reach)
      .filter((t) => off(t) < wide)
      .sort((a, b) => off(a) - off(b));
    return best?.to ?? aim;
  }
