/**
 * What shots, blasts and fire do round them: what they see and hear of it, who runs or burns in the shop where they are, and what it does to
 * themselves. The bang itself: `bang.ts`. No screen.
 */
import { armOf, isThrown } from "../../people/arms";
import { OWN_BLAST, painOfBlast } from "../../people/health";
import { isHall } from "../../shops/company";
import { BELOW } from "../afloat";
import { carOf } from "../guest";
import { APART } from "../height";
import { WAR } from "../law";
import type { Loose } from "../loose";
import type { Muzzle } from "../muzzle";
import { helmOf, isShip } from "../vessel";
import { further, isAtStreet, leaves } from "../ways";
import type { World } from "../world";

/** Metres further than an explosion reaches, in which everybody in a shop gets away from it. */
const BLAST_HEARD = 14;

export function glimpse(me: World, from: Muzzle, arm: number, shop = 0) {
  if (shop === 0) me.booms(from.x, from.y);
  // Out of the window of a shop they see it too when somebody shoots on the street.
  const window = shop === 0 && me.inside && isAtStreet(me.inside.unit);
  if (me.shop !== shop && !window) return;
  if (shop !== 0) me.company?.panic(me.company.toRoom(from.x, from.y), "shot");
  // The police shoot at them in a bank, so its guards do too (decision 563).
  if (me.inside && me.heat >= WAR) me.inside.nerves.joins(me.foeIn(me.inside));
  // From the end of the gun, or it would stop in whoever holds it.
  const [x, y] = [from.x + Math.cos(from.dir) * 0.6, from.y + Math.sin(from.dir) * 0.6];
  me.fight.seen({ ...from, x, y }, arm);
}
/** Another player shoots, in that shop or on the street. What comes out of a shop they see from its window on. */
export function watches(me: World, from: Muzzle, arm: number, shop: number, car: Loose | null) {
  const { inside, fight } = me;
  const { stands } = me.town;
  if (shop === me.shop || (shop === 0 && inside && isAtStreet(inside.unit))) {
    fight.seen(from, arm, car);
    return;
  }
  if (shop === 0 || isHall(shop)) return;
  const unit = stands.unitOf(shop, from.x, from.y);
  const out = unit && leaves(stands, unit, from, armOf(arm).reach);
  if (out === null) return;
  const window = further(from, out);
  fight.seen(window, arm);
  if (!isThrown(armOf(arm).gun)) me.booms(window.x, window.y);
}
export function quake(me: World, x: number, y: number, reach: number) {
  if (me.safe) return;
  const { company, town, hero } = me;
  company?.people.forEach((p, n) => {
    const [px, py] = company.toMap(p.a, p.b);
    const [dx, dy] = [px - x, py - y];
    const far = Math.hypot(dx, dy) || 1;
    if (far >= reach || p.down > 0 || Math.abs(company.heightOf(p) - hero.h) > APART) return;
    const push = 5 * (1 - far / reach) + 1.5;
    const blow = { vx: (dx / far) * push, vy: (dy / far) * push, hurts: true };
    town.systems.ragdolls.because(p, "blast");
    town.brawl(company, n, 100, { ...blow, burns: far < reach / 2 }, me);
  });
}
/** Their own fire on the floor of the shop or the station they are in: whoever stands in it burns. */
export function smoulder(me: World) {
  const { town } = me;
  const company = me.company ?? me.hole;
  if (!company || me.safe) return;
  for (const p of town.flames) {
    if (p.behind || !company.covers(p.x, p.y)) continue;
    if (!town.together(p.shop, me.shop, p.x, p.y)) continue;
    company.panic(company.toRoom(p.x, p.y), "fire");
    if (p.by !== me) continue;
    company.people.forEach((q, n) => {
      const [x, y] = company.toMap(q.a, q.b);
      const [dx, dy] = [x - p.x, y - p.y];
      const far = Math.hypot(dx, dy) || 1;
      if (far >= p.wide || q.down > 0 || Math.abs(company.heightOf(q) - p.h) > 1) return;
      const blow = { vx: (dx / far) * 3, vy: (dy / far) * 3, hurts: true, burns: true };
      town.brawl(company, n, 100, blow, me);
    });
  }
}
/** `h`: how high it went off, for on the street. */
export function blasted(
  me: World,
  x: number,
  y: number,
  reach: number,
  car: Loose | null,
  shop = 0,
  h?: number,
) {
  const { hero } = me;
  if (shop === 0) me.booms(x, y, reach + BLAST_HEARD, "blast");
  else if (me.shop === shop) me.company?.panic(me.company.toRoom(x, y), "blast");
  const own = car !== null && carOf(hero) === car;
  if (own) {
    const [ax, ay] = isShip(car) ? helmOf(car) : [car.x + 1.5, car.y + 1.5];
    Object.assign(hero, { car: null, rides: null, x: ax, y: ay });
  }
  if (carOf(hero) || me.shop !== shop || me.aboard || me.safe) return;
  const [dx, dy] = [hero.x - x, hero.y - y];
  const far = Math.hypot(dx, dy) || 1;
  if (far >= reach) return;
  // Not through the deck of a bridge (decision 600). Who swims is below it.
  const self = { x: hero.x, y: hero.y, h: hero.swims ? BELOW : hero.h };
  if (!own && h !== undefined && me.town.floors.keepsApart({ x, y, h }, self)) return;
  const push = 18 - (far / reach) * 10;
  // Nobody flies through the wall of a shop.
  if (me.inside) hero.down = me.vitals.steady ? hero.down : Math.max(hero.down, 1.4);
  else me.knock((dx / far) * push, (dy / far) * push);
  me.mess.ignite(hero, 5);
  me.harm.throws("blast");
  // Fireworks are the only ones that small.
  me.hurt(own ? OWN_BLAST : painOfBlast(far, reach) * Math.min(1, reach / 6), "blast");
}
