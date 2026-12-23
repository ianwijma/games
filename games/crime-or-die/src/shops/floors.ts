/** Buildings with floors above each other, whatever is in them: a mall or a hotel. */
import type { City, House } from "../map/index";
import { hotelFloors, hotelOf, hotelRoom } from "./hotel";
import { layoutOf, type Room } from "./layout";
import { floorsOf, type Mall, mallOf, mallRoom } from "./mall";
import { type Unit, unitsOf } from "./units";

export const towerOf = (city: City, house: House): Mall | null =>
  mallOf(city, house) ?? hotelOf(city, house);

/** Every floor of it as one big shop, the ground floor first. */
export const levelsOf = (tower: Mall): Unit[] =>
  tower.hotel ? hotelFloors(tower) : floorsOf(tower);

/** Everything you can walk into from the street in a building. */
export function doorsOf(city: City, house: House): Unit[] {
  const tower = towerOf(city, house);
  const shops = unitsOf(city, house);
  return tower ? [...levelsOf(tower).slice(0, 1), ...shops] : shops;
}

/** The room behind a door, whatever kind of building it is in. */
export function roomOf(unit: Unit): Room {
  if (unit.mall?.hotel) return hotelRoom(unit);
  if (unit.mall) return mallRoom(unit);
  return layoutOf(unit.kind, unit.wide, unit.deep, unit.seed);
}
