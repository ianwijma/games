/**
 * In a car that fell in the water (feedback 357): how long they still have in there, and what it does to them. How the car goes down:
 * `depths.ts` and `sinking.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import { DROWNS, FULL } from "../../people/health";
import { carOf } from "../guest";
import { UNDER as DEEP, fellIn, isUnder } from "../sinking";
import type { World } from "../world";



  /** Nothing holds them on a bike, so there they swim at once. In a car they have no air as soon as it is below the water. */
  export function drowns(me: World) {
    const { hero, vitals } = me;
    const car = carOf(hero);
    if (!car || !fellIn(car)) return;
    if (car.vehicle.family === "bike") {
      const { x, y } = car;
      Object.assign(hero, { car: null, rides: null, x, y, h: 0, v: 1, swims: true });
      return;
    }
    if (!isUnder(car) || !vitals.hurt(DROWNS * STEP, true)) return;
    me.how = "drown";
    me.collapse();
  }
  /** How they are doing in there. `left`: which part of the time until it is below the water, and after that of their own air. */
  export function sinking(me: World): { left: number; under: boolean } | null {
    const { hero, vitals } = me;
    const car = carOf(hero);
    if (!car || !fellIn(car) || vitals.condition !== "up") return null;
    const under = isUnder(car);
    return { under, left: under ? vitals.health / FULL : 1 - (car.sunk ?? 0) / DEEP };
  }
