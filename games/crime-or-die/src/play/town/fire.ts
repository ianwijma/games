/**
 * Fire that is everybody's: who runs around on fire until they fall, all that burns on the ground in one list, and where the flame of a
 * flamethrower ends. What burns until somebody puts it out is in `features/fire/rules.ts`, and what the fire of a bottle does in
 * `features/shells/rules.ts`. No screen.
 */
import type { Walker } from "../../traffic/walker";
import type { Pool } from "../flying";
import type { Guest } from "../guest";
import type { Town } from "../town";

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
/** Fire on another player. Their own device knows what that does to them. */
export function scald(town: Town, _friend: string, _much: number) {}
/** All fire on the ground: where bottles broke, and the floors that burn. */
export function flames(town: Town): Pool[] {
  const { all } = town.systems.fire.spread;
  if (all.length === 0) return town.systems.shells.pools;
  return [...town.systems.shells.pools, ...all];
}
/** The flame of a flamethrower ends there, in a shop or in one that is open to the street. */
export function kindles(
  town: Town,
  x: number,
  y: number,
  h: number,
  shop: number,
  by: Guest | null,
) {
  town.systems.fire.spread.light(x, y, h, shop, 1.1, 0.4, by);
  if (shop === 0) town.systems.oil.light(x, y, 1.1, by);
}
