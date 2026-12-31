/**
 * Shots at somebody who plays, by who does not: whether one hits, how far past them it goes, what is in the way, and what it costs them or
 * their car. Everybody sees it. Also what flies on by itself, such as a rocket. How a bullet flies is in `play/shots.ts`. No screen.
 */
import { STEP, speedOf } from "../../drive/car";
import { hash, unit } from "../../map/num";
import { numberOfArm } from "../../people/arms";
import { GUN } from "../../shops/lawconsts";
import { OFFICER, isTank } from "../army";
import { carOf, type Guest } from "../guest";
import { ARMOUR, CREEPS, chanceOf } from "../law";
import type { End } from "../lives";
import type { Loose } from "../loose";
import type { Muzzle } from "../muzzle";
import { PATROL } from "../patrol";
import { boxAhead, trace } from "../shots";
import type { Shot } from "../shove";
import { isShip } from "../vessel";
import type { Town } from "../town";



  /**
   * One of the police shoots at somebody who plays, or at the car they sit in. `aims`: how likely it hits who stands still
   * close by. `how`: who shoots. `own`: the car it comes out of. `floor`: the shop both of them are in. `gun`: what with.
   */
  export function shootsAt(town: Town, 
    from: Omit<Muzzle, "dir">,
    at: Guest,
    aims: number,
    how: End,
    { own = null, floor = null, into = null, gun = OFFICER }: Shot = {},
  ) {
    const { x, y, h } = from;
    const { hero, near } = at;
    // Whoever steers a container ship stands on its deck, for everybody to see.
    const sits = carOf(hero);
    const car = sits && isShip(sits) ? null : sits;
    const goal = car ?? hero;
    const far = Math.hypot(goal.x - x, goal.y - y);
    const chance = chanceOf(aims * gun.aims, far, car ? speedOf(car) : hero.v, car !== null, gun);
    const [a, b] = [town.dice(), town.dice()];
    // Past them, by half their width or more: a car is wider than somebody on foot.
    const wide = (car ? 2.4 : 0.8) + b * 1.8;
    const off = a < chance ? 0 : (b < 0.5 ? -1 : 1) * Math.atan2(wide, Math.max(2, far));
    const dir = Math.atan2(goal.y - y, goal.x - x) + off;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    town.crack({ x, y, h, dir }, numberOfArm(gun.arm), floor?.id);
    if (!floor) town.bang(x, y);
    if (off !== 0) return;
    const room = floor ?? into;
    if (room) {
      if (room.clear(from, hero)) at.mugged(gun.hurts, c * gun.push, s * gun.push, how);
      return;
    }
    const around = { near, flow: town.flow, loose: town.loose, town: town };
    const muzzle = { x: x + c * 0.6, y: y + s * 0.6, h, dir };
    const stop = trace(around, muzzle, far + 4, car ? [] : [hero], own);
    if (stop.friend) at.mugged(gun.hurts, c * gun.push, s * gun.push, how);
    if (!car) return;
    // Only when nothing else was in the way.
    const door = boxAhead(car, muzzle.x, muzzle.y, c, s);
    if (door === null || stop.far < door - 0.1 || car.damage >= 100) return;
    car.damage = Math.min(100, car.damage + gun.car * (ARMOUR[car.vehicle.name] ?? 1));
    town.flash("glass", car.x, car.y);
    // Whoever just sits there gets it through the window. Of a long shot there are no pieces of glass left to do that.
    const window = door < GUN.window && !isTank(car);
    if (speedOf(car) < CREEPS && window) at.mugged(gun.hurts, 0, 0, how);
  }
  /** Somebody who does not play shoots. Everybody has to see that. `shop`: in there, or 0 for the street. */
  export function crack(town: Town, from: Muzzle, arm: number, shop = 0) {
    for (const g of town.guests) g.glimpse(from, arm, shop);
  }
  /** The clock is in it, or every game would begin with the same row of misses. */
  export function dice(town: Town): number {
    return unit(hash(town.thrown++, Math.round(town.now / STEP), 5, 211));
  }
  /** Sends off a rocket or a burning bottle, `far` metres. `out`: from the window on, out of the shop they are in. */
  export function launch(town: Town, by: Guest, arm: number, from: Muzzle, far: number, out = false) {
    town.systems.shells.shoots(by, arm, from, far, out);
  }
  /** The army does that, at somebody who plays. `own`: the tank it comes out of. Every page has to see it. */
  export function bombards(town: Town, at: Guest, arm: number, from: Muzzle, far: number, own: Loose | null = null) {
    town.shells.launch(PATROL, arm, from, far, at.near, 0, own);
    town.bang(from.x, from.y);
  }
