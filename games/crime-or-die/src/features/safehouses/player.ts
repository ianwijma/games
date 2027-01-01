/**
 * What somebody does in a safehouse: how they come home, what they do before the things in there, and going through its door at the water
 * (row 135). Where those doors are: `play/waterdoor.ts`. No screen.
 */
import { speedOf } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import { carOf } from "../../play/guest";
import { APART } from "../../play/height";
import type { Indoors } from "../../play/indoors";
import { SLOW } from "../../play/loose";
import { isShip } from "../../play/vessel";
import type { World } from "../../play/world";
import { arrivesAt, isAtControl, isAtGo, isAtHatch, upFrom } from "../../shops/den";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { FROM_BOAT, STEPS_ON } from "./rules";
import type { WaterDoor } from "./types";

/**
 * They come in as number `n`: on their own feet, as good as new, with all they had. For the night, or in the morning, and
 * then the door is open (feedback 226).
 */
export function comeHome(me: Indoors, unit: Unit, n: number, night = true) {
  const { a, b } = arrivesAt(unit, n);
  const [x, y] = onMapOf(unit, a, b);
  me.arrive(x, y);
  // Not on the pavement up there.
  Object.assign(me.hero, { x, y, dx: -unit.uy, dy: unit.ux });
  me.shut = night ? unit : null;
  me.goesInto(unit);
}
/** They are in there now, by another way than its front door. */
export function goesInto(me: Indoors, unit: Unit) {
  me.inside = me.shops.get(unit.key) ?? me.furnish(unit);
}
/** They stand still on the spot in a safehouse where the next day begins. */
export function waitsAtGo(me: Indoors): boolean {
  const { inside, hero } = me;
  if (!me.safe || !inside || hero.down > 0 || hero.v > 0.3) return false;
  return isAtGo(inside.unit, inside.toRoom(hero.x, hero.y));
}
export function canRead(me: Indoors): boolean {
  const { inside, hero, report } = me;
  if (!report || !me.safe || !inside || hero.down > 0) return false;
  return isAtControl(inside.unit, inside.toRoom(hero.x, hero.y));
}
export function reads(me: Indoors): boolean {
  const can = canRead(me);
  if (can) me.report?.();
  return can;
}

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
