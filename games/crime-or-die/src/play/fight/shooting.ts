/**
 * A shot with bullets: which way each of them goes, what it does to what it meets, who hears it, and what others see of it. The dice are a row
 * of their own for everybody who fights, one throw for each bullet. How a bullet flies is in `shots.ts` and `ways.ts`. No screen.
 */
import { hash, unit } from "../../map/num";
import { armOf, type Arm, type Gun } from "../../people/arms";
import { BROAD } from "../airborne";
import { paddingOf } from "../army";
import { MOST_TRACES } from "./numbers";
import { carOf } from "../guest";
import type { Loose } from "../loose";
import type { Muzzle } from "../muzzle";
import { lineThrough, type Line } from "../seats";
import { endOf, roundAhead, type Stop } from "../shots";
import { further } from "../ways";
import type { Fight } from "../fight";

/** Whether a bullet stopped in somebody or in a car, and not in a wall or in nothing. */
const isSomebody = ({ walker, friend, car, person }: Stop): boolean =>
  walker !== undefined || friend !== undefined || car !== undefined || person !== undefined;

  /** Shows a bullet that somebody else shot, on this page. `car`: the one they shot it out of. */
  export function seen(fight: Fight, from: Muzzle, number: number, car: Loose | null = null) {
    const { gun, reach } = armOf(number);
    if (gun?.shot !== "bullets") return;
    ways(fight, from.dir, gun).forEach((dir, k) => {
      const own = { ...from, dir };
      const goes = reach + (car ? endOf(car, dir) : 0);
      trail(fight, number, own, fight.way(own, goes, [], car), k === 0, car);
    });
  }
  /** Which way every bullet of one shot goes. */
  function ways(fight: Fight, dir: number, { pellets, spread }: Gun): number[] {
    return Array.from({ length: pellets }, (_, k) => {
      const roll = unit(hash(fight.rolled++, 5, 11, 83)) * 2 - 1;
      // More than one goes all over the fan, never all to one side.
      const own = pellets > 1 ? ((k + 0.5) / pellets) * 2 - 1 : 0;
      return dir + (own * 0.7 + roll * (pellets > 1 ? 0.3 : 1)) * spread;
    });
  }
  function trail(fight: Fight, 
    arm: number,
    { x: fx, y: fy, h, dir }: Muzzle,
    { far, hard = false }: Stop,
    first: boolean,
    car: Loose | null = null,
  ) {
    const from = { x: fx, y: fy, h, dir };
    fight.traces.push({ ...from, arm, far, hard, first, car, since: fight.me.now });
    if (fight.traces.length > MOST_TRACES) fight.traces.shift();
    const [x, y] = [from.x + Math.cos(from.dir) * far, from.y + Math.sin(from.dir) * far];
    if (hard) fight.me.mess.ping(x, y, from.h);
  }
  export function shoot(fight: Fight, arm: Arm, gun: Gun, dir: number) {
    const { me } = fight;
    const { hero, town } = me;
    const { x, y, h } = hero;
    const own = carOf(hero);
    /** What every one of them has to take, together. Two bullets in one are one blow. */
    const hits = new Map<unknown, { n: number; dir: number; stop: Stop }>();
    const lines = new Map<Loose, Line[]>();
    let air = 0;
    /** Where the first one came out on the street, when they are in a shop. */
    let outside: Muzzle | null = null;
    ways(fight, dir, gun).forEach((way, k) => {
      const from = { x, y, h, dir: way };
      const stop = fight.way(from, arm.reach + fight.rim(way), fight.rivals, own);
      if (stop.out !== undefined) outside ??= further(from, stop.out + 0.5);
      const up = fight.upTo(from, arm.reach);
      if (up !== null && (up < stop.far || !isSomebody(stop))) {
        // Over all that stands in the street, into the helicopter.
        trail(fight, fight.armed, from, { far: up }, k === 0, own);
        air++;
        return;
      }
      trail(fight, fight.armed, from, stop, k === 0, own);
      if (stop.glass && !me.safe) {
        const [c, s] = [Math.cos(way), Math.sin(way)];
        const wide = me.inside && stop.out === undefined ? 0.2 : 0.9;
        me.cracks(x + c * stop.far, y + s * stop.far, wide, c * 4, s * 4);
      }
      // It goes on behind these.
      fight.smashes(from, way, stop.panes);
      const shop = stop.place ?? me.inside;
      if (shop) {
        const [vx, vy] = [Math.cos(way) * 4, Math.sin(way) * 4];
        const { piece, grazed = [] } = stop;
        // The last thing it skims: what they aim at on a table, and not the table before them. Or all of it.
        const low = arm.tears ? grazed : grazed.slice(0, 1);
        for (const p of piece ? [piece, ...low] : low) fight.wreck(shop, p, arm.car, vx, vy);
      }
      const who = stop.walker ?? stop.friend ?? stop.person;
      const what = who ?? stop.thing ?? stop.cart ?? stop.car?.();
      if (what === undefined || what === null) return;
      if (stop.car) {
        // Whoever sits right where it goes through.
        const car = what as Loose;
        lines.set(car, [...(lines.get(car) ?? []), lineThrough(car, from)]);
      }
      const old = hits.get(what);
      if (old) old.n++;
      else hits.set(what, { n: 1, dir: way, stop });
    });
    // Before the car itself: whoever is hit does not race off any more.
    for (const [car, all] of lines) town.shootsInto(car, all, me);
    for (const [what, { n, dir: way, stop }] of hits) {
      const [vx, vy] = [Math.cos(way) * arm.push, Math.sin(way) * arm.push];
      const much = (each: number) => Math.min(100, each * n);
      const { hurts } = arm;
      if (stop.walker || stop.person !== undefined) {
        const worn = stop.walker && arm.gun?.pierces ? paddingOf(stop.walker.kind.name) : 1;
        fight.harm(stop, much(arm.people) / worn, { vx, vy, hurts, burns: false });
      } else if (stop.friend) {
        town.strike(stop.friend.id, much(arm.player), vx, vy);
        town.flash("shout", stop.friend.x, stop.friend.y);
      } else if (stop.thing) town.smash(stop.thing, vx, vy, me);
      else if (stop.cart) town.trample(stop.cart, vx, vy, me);
      else town.dent(what as Parameters<typeof town.dent>[0], much(arm.car), vx, vy, me);
    }
    if (air > 0) town.systems.helicopters.hit(air * arm.car, me);
    fight.bang(outside);
    me.shake = Math.max(me.shake, 0.05 + arm.push * 0.008);
  }
  /** Metres over the ground to the police helicopter, when a bullet goes that way. Null: it goes past, or there is none. */
  export function upTo(fight: Fight, { x, y, dir }: Muzzle, reach: number): number | null {
    const { flying } = fight.me.town.systems.helicopters;
    if (!flying || flying.falls || fight.me.company) return null;
    const far = roundAhead(flying, BROAD, x, y, Math.cos(dir), Math.sin(dir));
    return far !== null && far < reach ? far : null;
  }
  /**
   * Whoever hears it runs. In a shop or a station only those who are in there. `outside`: where it came out on the street, so
   * everybody there hears it too.
   */
  export function bang(fight: Fight, outside: Muzzle | null = null) {
    const { town, inside, company, hero, safe } = fight.me;
    // Whoever works in a safehouse is used to it.
    if (safe) return;
    if (outside) {
      town.bang(outside.x, outside.y, fight.me);
      fight.me.booms(outside.x, outside.y);
    }
    if (company) {
      company.panic(company.toRoom(hero.x, hero.y), "shot", fight.me.foeIn(company));
      town.systems.callers.loud(fight.me, company.id, hero.x, hero.y);
    } else {
      town.bang(hero.x, hero.y, fight.me);
      // Also who is in a shop close by, or in the one they shoot into.
      fight.me.booms(hero.x, hero.y);
    }
    if (inside) fight.me.offends(inside, null, true);
  }
