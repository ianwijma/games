/**
 * Fire and water: who runs around on fire until they fall, trees and wrecks that burn until somebody comes or nobody does, and the cannon of
 * a fire engine. How fire goes through a building is in `play/spread.ts`, and the fire brigade in `traffic/brigade.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { Jet } from "../../traffic/brigade";
import type { Walker } from "../../traffic/people";
import type { Fire } from "../effects";
import type { Guest } from "../guest";
import { APART } from "../height";
import type { HoseLine } from "../hoses";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import type { Pool } from "../shells";
import type { Town } from "../town";

/** Metres the water of a fire engine reaches. */
const CANNON = 19;

  /** Sets somebody on fire. They run away from it, and fall a moment later. */
  export function torch(town: Town, w: Walker, dx: number, dy: number, by: Guest | null) {
    if (town.torched.has(w) || w.state === "fly" || w.state === "lie") return;
    town.mess.ignite(w, 5);
    town.torched.set(w, { until: town.now + 1.1 + w.look.dice * 0.9, by });
    town.flow.people.panic(w, dx, dy);
  }
  /** Whoever burned long enough goes down. */
  export function fall(town: Town) {
    for (const [w, { until, by }] of town.torched) {
      if (until > town.now) continue;
      town.torched.delete(w);
      if (!town.mess.burns(w) || !town.flow.people.walkers.includes(w)) continue;
      // On the way they were going.
      const v = Math.hypot(w.vx, w.vy);
      const [ux, uy] = v > 0.2 ? [w.vx / v, w.vy / v] : [w.dx, w.dy];
      town.runDown(w, ux * 3, uy * 3, by, true);
    }
  }
  /** A tree begins to burn. */
  export function light(town: Town, tree: Kerb) {
    town.kindle(tree, null);
  }
  /** Fire on another player. Their own device knows what that does to them. */
  export function scald(town: Town, _friend: string, _much: number) {}
  /** What somebody sees of those hoses. */
  export function hosesFor(town: Town, who: Pick<Guest, "shop" | "hero">): readonly HoseLine[] {
    return town.hoses.seenBy(who);
  }
  /** All fire on the ground: where bottles broke, and the floors that burn. */
  export function flames(town: Town): Pool[] {
    const { all } = town.spread;
    if (all.length === 0) return town.shells.pools;
    return [...town.shells.pools, ...all];
  }
  /** The flame of a flamethrower ends there, in a shop or in one that is open to the street. */
  export function kindles(town: Town, x: number, y: number, h: number, shop: number, by: Guest | null) {
    town.spread.light(x, y, h, shop, 1.1, 0.4, by);
    if (shop === 0) town.spills.oil.light(x, y, 1.1, by);
  }
  /** They pull a container open that floats beside their boat. */
  export function unboxes(town: Town, by: Guest, box: Loose) {
    town.spills.opens(by, box);
  }

  /** A tree or a wreck begins to burn. */
  export function kindle(town: Town, tree: Kerb | null, car: Loose | null) {
    const at = tree ?? car;
    if (!at || town.fires.some((f) => f.tree === at || f.car === at)) return;
    const own = tree
      ? { high: 4.4, size: 2.6, left: 45, water: 4 }
      : { high: 0.8, size: 1.4, left: 150, water: 3 };
    town.fires.push({ x: at.x, y: at.y, h: at.h, since: town.flow.now, tree, car, ...own });
    if (town.fires.length > 30) town.fires.shift();
  }

  export function blaze(town: Town) {
    for (let i = town.fires.length - 1; i >= 0; i--) {
      const f = town.fires[i] as Fire;
      f.left -= STEP;
      if (f.car) [f.x, f.y, f.h] = [f.car.x, f.car.y, f.car.h];
      const gone = f.car !== null && !town.loose.includes(f.car);
      if (f.water > 0 && f.left > 0 && !gone) continue;
      if (f.car) f.car.doused = true;
      // Nobody came in time: only a black spot is left of the tree.
      else if (f.tree && f.water > 0) town.stands.take(f.tree.key, f.tree.x, f.tree.y);
      town.fires.splice(i, 1);
    }
    town.shards.step(
      STEP,
      town.fires
        .filter((f) => Math.abs(f.h) <= APART)
        .map((f) => ({ ...f, by: f.car?.by ?? null })),
    );
    town.flow.blazes = [...town.fires, ...town.spread.blazes];
  }

  /** Where the water of a fire engine goes: straight ahead. */
  export function jetOf(town: Town, car: Loose): Jet {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = { x: car.x + c * 1.5, y: car.y + s * 1.5 };
    return { ...from, tx: from.x + c * CANNON, ty: from.y + s * CANNON };
  }
  /** The cannon of a fire engine is on, and everything in the way gets it. */
  export function spray(town: Town, car: Loose): Jet {
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const from = town.jetOf(car);
    const inJet = (x: number, y: number, more: number) => {
      const [dx, dy] = [x - from.x, y - from.y];
      const a = dx * c + dy * s;
      return a > 2 && a < CANNON + 1 && Math.abs(dy * c - dx * s) < 0.6 + a * 0.05 + more;
    };
    for (const w of town.flow.people.walkers) {
      if (!inJet(w.x, w.y, 0.3)) continue;
      town.mess.fires.delete(w);
      // It throws them over, but nobody needs an ambulance for that.
      town.flow.people.hit(w, c * 11, s * 11, true);
    }
    for (const o of town.loose) {
      if (o === car || Math.abs(o.h - car.h) > APART || !inJet(o.x, o.y, o.wide / 2)) continue;
      const push = (9000 / o.mass) * STEP;
      [o.vx, o.vy] = [o.vx + c * push, o.vy + s * push];
      // In time: it does not explode any more.
      if (o.damage < 100 && o.fuse !== Infinity) town.heal(o, 80);
    }
    for (const f of town.fires) if (inJet(f.x, f.y, f.size / 2)) f.water -= STEP * 2;
    for (const p of town.shells.pools) if (inJet(p.x, p.y, 1.5)) p.left -= STEP * 5;
    town.spread.quench((x, y) => inJet(x, y, 1.2));
    return from;
  }
