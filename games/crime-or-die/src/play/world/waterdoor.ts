/**
 * Going through the door of a safehouse at the water (row 135): from where they can, and what that does. Where those doors are:
 * `play/waterdoor.ts`. No screen.
 */
import { speedOf } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import { isAtHatch, upFrom } from "../../shops/den";
import { onMapOf } from "../../shops/units";
import { carOf } from "../guest";
import { APART } from "../height";
import { SLOW } from "../loose";
import { isShip } from "../vessel";
import { FROM_BOAT, STEPS_ON, type WaterDoor } from "../waterdoor";
import type { World } from "../world";



  /**
   * The one they can go through from here: on foot at the hatch, out of a boat that lies beside it, or at the ladder in the
   * safehouse. At night nobody goes out.
   */
  export function waterDoor(me: World): WaterDoor | null {
    const { hero, town, inside, machines } = me;
    if (hero.down > 0 || hero.z > 0 || machines.run) return null;
    if (me.shut || me.held || me.seat) return null;
    const car = carOf(hero);
    const { waterDoors } = town;
    if (inside) {
      const { unit } = inside;
      if (car || !me.safe || !isAtHatch(unit, inside.toRoom(hero.x, hero.y))) return null;
      return waterDoors.find((d) => d.unit.key === unit.key) ?? null;
    }
    if (me.away || Math.abs(hero.h) > APART) return null;
    if (car && (!isBoat(car) || isShip(car) || speedOf(car) > SLOW)) return null;
    const far = car ? FROM_BOAT + car.wide / 2 : hero.swims ? FROM_BOAT / 2 : STEPS_ON;
    const at = car ?? hero;
    return waterDoors.find((d) => Math.hypot(d.x - at.x, d.y - at.y) < far) ?? null;
  }
  /** In or out. A boat stays where it is. */
  export function usesWaterDoor(me: World): boolean {
    const door = me.waterDoor();
    if (!door) return false;
    const { unit, x, y, dx, dy } = door;
    const still = { rides: null, swims: false, z: 0, vz: 0, vx: 0, vy: 0 };
    if (me.inside) me.send({ x, y, dx, dy, ...still });
    else {
      const { a, b } = upFrom(unit);
      const [px, py] = onMapOf(unit, a, b);
      me.send({ x: px, y: py, dx: -unit.uy, dy: unit.ux, ...still });
      me.goesInto(unit);
    }
    return true;
  }
