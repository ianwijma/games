/**
 * The bag with cash: picking one up, putting down all they have on them, and taking what a friend who is down has. Where bags lie:
 * `supplies.ts`. No screen.
 */
import { inBox } from "../../drive/car";
import type { Friend } from "../../people/health";
import type { Drop } from "../drop";
import { carOf } from "../guest";
import { BODY } from "../shove";
import type { World } from "../world";



  /** The bag beside them that they could pick up. */
  export function bagHere(me: World): Drop | null {
    const { vitals, machines, seat } = me;
    if (vitals.condition !== "up" || me.held || me.inBed || seat || machines.run) return null;
    return me.town.supplies.bagBy(me);
  }
  export function pickUp(me: World): boolean {
    const bag = me.bagHere();
    if (bag) me.town.grab(me, bag);
    return bag !== null;
  }
  /** Whether they can put down all they have on them. Not where it would drive or float away. */
  export function canPutDown(me: World): boolean {
    const { hero, vitals, machines } = me;
    if (me.score <= 0 || vitals.condition !== "up" || me.held || me.inBed) return false;
    // Under the next train it would be gone.
    if (me.aboard || me.travels?.onRails) return false;
    if (machines.run || me.lifting || me.hoist || me.seat) return false;
    return hero.down <= 0 && hero.z <= 0 && !hero.swims;
  }
  export function putDown(me: World): boolean {
    if (!me.canPutDown()) return false;
    const { x, y } = bagSpot(me);
    me.town.leaveBag(me, me.score, x, y);
    me.score = 0;
    return true;
  }
  /** Right before their feet, or out of the window of the car they sit in. */
  function bagSpot(me: World): { x: number; y: number } {
    const { hero, near } = me;
    const car = carOf(hero);
    if (car) return me.beside(car, hero.car !== null) ?? hero;
    // On a platform it could fall off the edge.
    if (me.hall) return hero;
    const at = { x: hero.x + hero.dx * 0.7, y: hero.y + hero.dy * 0.7 };
    const free = !me.inside && !near.wallsAt(hero.h).some((w) => inBox(w, at.x, at.y, BODY));
    return free ? at : hero;
  }
  /** The friend beside them who is down and has cash on them. */
  export function purse(me: World): Friend | null {
    const down = me.patient();
    return down?.cash ? down : null;
  }
  /** Takes what that friend has on them. It falls beside them, so picking it up is a choice of its own. */
  export function rob(me: World): boolean {
    const friend = me.purse();
    if (friend) me.town.rob(friend.id);
    return friend !== null;
  }
