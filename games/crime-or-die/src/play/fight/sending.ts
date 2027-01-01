/**
 * What leaves their hands and flies on by itself, such as a rocket or a bottle, and the flame of a flamethrower. What happens once it flies is
 * in `shells.ts`. No screen.
 */
import { comesDown, isThrown } from "../../people/arms";
import { carOf } from "../guest";
import { SPEED, fuseOf } from "../shells";
import { outOf } from "../shots";
import { further } from "../ways";
import type { Fight } from "../fight";



  /** A rocket or a bottle leaves their hands. */
  export function send(fight: Fight, { dir, far: points }: { dir: number; far?: number }) {
    const { me, armed, arm } = fight;
    const { x, y, h } = me.hero;
    const { far, out, panes } = fight.sight(dir, points);
    // A rocket finds its own way: what drives there now can be gone when it comes. In a shop only this page
    // knows what is in the way.
    const rocket = !comesDown(arm.gun);
    const outside = out === undefined ? null : further({ x, y, h, dir }, out);
    if (outside && out !== undefined) {
      // From the window on it is something on the street.
      fight.smashes({ x, y, h, dir }, dir, panes);
      me.town.launch(me, armed, outside, (rocket ? arm.reach : far) - out, true);
    } else {
      const from = outOf(carOf(me.hero), { x, y, h, dir }, far, me.hero.rides ? 1 : 0);
      me.town.launch(me, armed, from, rocket && !me.company ? arm.reach : from.far);
    }
    const thrown = isThrown(arm.gun);
    if (!thrown) fight.bang(outside);
    // A bottle that burns makes no bang, but nobody in there likes it.
    else if (me.inside && !me.safe) me.offends(me.inside, null, true);
    // Until it came down, and long enough to see what it did.
    const shot = arm.gun?.shot;
    const what = shot === undefined || shot === "bullets" || shot === "flame" ? "rocket" : shot;
    fight.look(dir, far / SPEED[what] + 1.1 + fuseOf(what));
    me.shake = Math.max(me.shake, rocket ? 0.3 : thrown ? 0.06 : 0.16);
  }
  /** Everything in the cone of a flamethrower burns. */
  export function spew(fight: Fight, dir: number) {
    const { me, arm } = fight;
    const { hero, town, near, company } = me;
    const stop = fight.sight(dir);
    // Not through a wall, but well around a lamp post.
    const among = fight.among(dir, Math.min(arm.reach + fight.rim(dir), stop.far + 0.8));
    const [vx, vy] = [Math.cos(dir) * arm.push, Math.sin(dir) * arm.push];
    const from = { x: hero.x, y: hero.y, h: hero.h, dir };
    const out = stop.out === undefined ? null : further(from, stop.out);
    // No window stays whole in that heat.
    fight.smashes(from, dir, stop.panes);
    for (const who of among([...fight.folk, ...(out ? fight.outdoors : [])], (o) => o.h)) {
      const { walker } = who;
      if (walker) town.torch(walker, walker.x - hero.x, walker.y - hero.y, me);
      else fight.harm(who, arm.people, { vx, vy, hurts: true, burns: true });
    }
    for (const f of among(fight.rivals, (o) => o.h)) town.scald(f.id, arm.player);
    fight.bang(out);
    me.shake = Math.max(me.shake, 0.04);
    const shop = stop.place ?? (out ? null : me.inside);
    // It does not break what stands there. It burns.
    if (shop) {
      const [ex, ey] = [Math.cos(dir) * stop.far, Math.sin(dir) * stop.far];
      town.kindles(hero.x + ex, hero.y + ey, hero.h, me.inside ? shop.id : 0, me);
    } else if (!company) {
      // Oil on the water in front of them.
      const reach = Math.min(arm.reach, stop.far) - 1;
      const [ex, ey] = [Math.cos(dir) * reach, Math.sin(dir) * reach];
      const oil = town.systems.oil.closest(hero.x + ex, hero.y + ey);
      const lights = oil && oil.off < 1 && oil.patch.lit < 0 && hero.h < 1.5;
      if (lights) town.kindles(hero.x + ex, hero.y + ey, hero.h, 0, me);
    }
    if (company && !out) return;
    const trees = near.kerbs.filter((k) => k.what === "tree");
    for (const k of among(trees, (o) => o.h, 0.5)) town.systems.fire.light(k);
    const car = stop.car?.();
    if (car) town.dent(car, arm.car, 0, 0, me);
  }
