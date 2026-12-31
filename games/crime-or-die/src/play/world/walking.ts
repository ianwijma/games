/**
 * One step on foot: on the street, in the water and in a shop, and everything that somebody can stand against. Which way they want to go:
 * `pace.ts`. Who drives into them: `falling.ts`. No screen.
 */
import { STEP, inBox, turnTo, type Box } from "../../drive/car";
import { WALL } from "../../shops/grid";
import { boxOfCart, boxOfTractor, boxesOf, boxesOfHauler, onRampOf } from "../boxes";
import { APART } from "../height";
import { boxOfKerb, pushOut } from "../nearby";
import { BODY, HIT } from "../shove";
import { meetsCar } from "./falling";
import { CRAWL, RUN, SWIM, WALK, runs } from "./pace";
import type { Wish, World } from "../world";



  export function walk(me: World, wish: Wish) {
    const { hero, town } = me;
    const [ax, ay, push] = me.towards(wish);
    const below = hero.swims || hero.h < -APART;
    const { water } = me.inside ? { water: false } : me.ground(hero.x, hero.y, below, hero.h);
    hero.swims = water;
    if (water) hero.h *= 0.9;
    const quick = me.style.shoes * (town.now < me.style.awake ? 1.12 : 1);
    // With something that heavy nobody runs.
    const { slow } = me.fight.arm;
    const pace = slow ? WALK * slow : runs(wish) ? RUN * quick : WALK;
    // In the water as on land: slowly by itself, and faster for who would run there (feedback 297).
    const goal = push * (water ? (runs(wish) ? CRAWL : SWIM) : pace);
    hero.v += Math.max(-28 * STEP, Math.min(22 * STEP, goal - hero.v));
    if (push > 0) {
      const turn = turnTo(Math.atan2(hero.dy, hero.dx), Math.atan2(ay, ax));
      const dir = Math.atan2(hero.dy, hero.dx) + turn * (1 - Math.exp(-STEP * 16));
      [hero.dx, hero.dy] = [Math.cos(dir), Math.sin(dir)];
    }
    // Who aims looks another way than they walk, and does not slip there when they stop.
    if (push > 0) me.goes = [ax, ay];
    let [x, y] = [hero.x + me.goes[0] * hero.v * STEP, hero.y + me.goes[1] * hero.v * STEP];
    hero.steps += hero.v * STEP;
    const shop = me.shopAt(x, y);
    if (shop && !me.refuses(shop)) {
      // In a shop only its own walls count, and those of the building do not.
      const p = shop.push(shop.toRoom(x, y), 0.3);
      // Only in the doorway somebody can get this far.
      if (me.shut?.key === shop.unit.key && p.b < WALL + 0.29) {
        p.b = WALL + 0.29;
        me.turnsAway("night");
      }
      [hero.x, hero.y] = shop.toMap(p.a, p.b);
      if (shop.open) {
        // Somebody drove in here, so there are cars as on the street.
        const cars = me.loose.filter((c) => Math.abs(c.h - hero.h) < APART);
        for (const c of cars) [hero.x, hero.y] = pushOut(c, hero.x, hero.y, BODY);
        for (const c of cars) if (inBox(c, hero.x, hero.y, 0.4)) meetsCar(me, c);
        if (hero.z > 0) return;
      }
      const over = shop.within(p);
      const stays = me.inside === shop && over > -0.5;
      me.inside = over > WALL || stays ? shop : null;
      const { ux, uy } = shop.unit;
      const lift = push > 0 ? shop.liftAt(p, ax * ux + ay * uy, ay * ux - ax * uy) : null;
      if (lift && me.inside) me.ride(shop, lift);
      if (push > 0.3) me.force(shop, ax * ux + ay * uy, ay * ux - ax * uy);
      else me.kick = 0;
      return;
    }
    me.inside = null;
    if (water) {
      // Down there nobody bumps into who is on the bridge.
      for (const b of me.near.walls) [x, y] = pushOut(b, x, y, BODY);
      [hero.x, hero.y] = [x, y];
      return;
    }
    const onStreet = Math.abs(hero.h) < APART;
    const met = onStreet ? me.flow.people.bump(x, y, BODY, hero.v > 5.5) : { x, y, bumped: null };
    [x, y] = [met.x, met.y];
    if (met.bumped && hero.v > 5.5) {
      hero.v = 3;
      if (!me.effects.some((e) => e.kind === "shout" && town.now - e.since < 1)) {
        town.flash("shout", x, y);
      }
    }
    // Out of every wall and every car, twice for corners.
    for (let k = 0; k < 2; k++) {
      for (const b of around(me, x, y)) [x, y] = pushOut(b, x, y, BODY);
      for (const t of me.near.kerbs) {
        if (!t.round || Math.abs(t.h - hero.h) > APART) continue;
        const far = Math.hypot(x - t.x, y - t.y);
        const room = t.round + BODY;
        if (far < room && far > 0) {
          [x, y] = [t.x + ((x - t.x) / far) * room, t.y + ((y - t.y) / far) * room];
        }
      }
    }
    const { travels } = me;
    // Round the railing of a stairwell, and by the open end down the stairs.
    if (travels?.blocks(x, y)) {
      if (!travels.blocks(x, hero.y)) y = hero.y;
      else if (!travels.blocks(hero.x, y)) x = hero.x;
      else if (!travels.blocks(hero.x, hero.y)) [x, y] = [hero.x, hero.y];
    }
    [x, y] = me.climbs.fenced(x, y);
    const f = town.floors.at(x, y, hero.h);
    // Nobody walks up a wall. On a steep side they climb, slowly.
    if (!f) {
      hero.v = 0;
      return;
    }
    const steep = Math.hypot(f.gx, f.gy);
    if (steep > 0.3) {
      const less = 1 / (1 + steep * 0.8);
      [x, y] = [hero.x + (x - hero.x) * less, hero.y + (y - hero.y) * less];
    }
    [hero.x, hero.y] = [x, y];
    const drop = hero.h - f.z;
    hero.h = f.z;
    if (drop > 0.6) {
      // Over the edge, the way they walk.
      const [vx, vy] = [me.goes[0] * hero.v, me.goes[1] * hero.v];
      Object.assign(hero, { z: drop, vz: 0, vx, vy, down: 0 });
      return;
    }
    // With any heat: no station refuses anybody (row 564).
    if (travels?.enter(hero)) return;
    // Somebody drives into them.
    for (const c of me.loose) {
      if (Math.abs(c.h - hero.h) < APART && inBox(c, x, y, 0.4)) meetsCar(me, c);
    }
    for (const p of town.planes(x, y)) if (inBox(p, x, y, 0.4)) me.runOver(p, p.vx, p.vy);
    for (const b of me.flow.bodies) {
      if (Math.abs(b.h - hero.h) > APART) continue;
      if (b.v < HIT || Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + 3) continue;
      const box = boxesOf(b).find((o) => inBox(o, x, y, 0.45));
      if (box) me.runOver(box, b.dx * b.v, b.dy * b.v);
    }
  }

  /** Every box somebody on foot can stand against. */
  export function around(me: World, x: number, y: number): Box[] {
    const { h } = me.hero;
    const { town, near } = me;
    const out: Box[] = near
      .wallsAt(h)
      .filter((w) => !w.bar && Math.abs(w.x - x) + Math.abs(w.y - y) < w.long + w.wide + 2);
    for (const k of near.kerbs) {
      if (k.what !== "car" || Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (Math.abs(k.h - h) <= APART) out.push(boxOfKerb(k, town.stands.vehicleAt(k)));
    }
    for (const c of me.loose) {
      if (Math.abs(c.h - h) > APART || onRampOf(c, x, y, h)) continue;
      out.push(c, ...(c.trailer ? [c.trailer] : []));
    }
    for (const r of town.haulers(x, y)) {
      if (Math.abs(r.h - h) < APART) out.push(...boxesOfHauler(r));
    }
    for (const b of me.flow.bodies) {
      if (Math.abs(b.x - x) + Math.abs(b.y - y) > b.long + 6) continue;
      if (Math.abs(b.h - h) > APART) continue;
      if (!onRampOf(b, x, y, h)) out.push(...boxesOf(b));
    }
    if (Math.abs(h) >= APART) return out;
    out.push(...near.carts.map(boxOfCart), ...me.trailers);
    out.push(...town.tractors(x, y).map(boxOfTractor), ...town.planes(x, y));
    return out;
  }
