/**
 * Buildings that you walk into as a whole: with floors above each other, or one big hall. A mall, a hotel, a bank, a police
 * station, a hospital, a warehouse or a safehouse.
 */
import type { House } from "../map/finder";
import type { City } from "../map/types";
import { bankExits, bankFloor, bankOf, bankRoom } from "./bank";
import { civicFloors, civicOf, civicRoom } from "./civic";
import type { CivicPlan } from "./civicplan";
import { civicExits } from "./civicsite";
import { denExits, denFloor, denOf, denRoom } from "./den";
import { WALL } from "./grid";
import { hotelDoor, hotelFloors, hotelOf, hotelRoom } from "./hotel";
import { layoutOf, panesOf } from "./layout";
import { exitsOf, floorsOf, mallOf, mallRoom } from "./mall";
import type { Exit, Room } from "./room";
import type { Mall, Unit } from "./unit";
import { unitsOf } from "./units";
import { warehouseExits, warehouseFloor, warehouseOf, warehouseRoom } from "./warehouse";

export const towerOf = (city: City, house: House): Mall | null =>
  mallOf(city, house) ??
  hotelOf(city, house) ??
  bankOf(city, house) ??
  civicOf(city, house) ??
  warehouseOf(city, house) ??
  denOf(city, house);

/** Every floor of it as one big shop, the ground floor first. */
export function levelsOf(tower: Mall): Unit[] {
  if (tower.bank) return bankFloor(tower);
  if (tower.civic) return civicFloors(tower);
  if (tower.warehouse) return warehouseFloor(tower);
  if (tower.den) return denFloor(tower);
  return tower.hotel ? hotelFloors(tower) : floorsOf(tower);
}

/** The floor with this number. Under the ground they count down from -1. */
export const floorAt = (tower: Mall, level: number): Unit | undefined =>
  levelsOf(tower).find((u) => u.mall?.level === level);

/** Its doors to the street, on the ground floor, and what kind of place they lead into. */
export function waysInto(tower: Mall): {
  what: "mall" | "hotel" | "bank" | CivicPlan["what"] | "warehouse" | "safehouse";
  exits: Exit[];
} {
  if (tower.den) return { what: "safehouse", exits: denExits(tower) };
  if (tower.bank) return { what: "bank", exits: bankExits(tower.bank.site) };
  if (tower.warehouse) {
    return { what: "warehouse", exits: warehouseExits(tower.warehouse.site) };
  }
  if (tower.civic) {
    const { site } = tower.civic;
    return { what: site.what, exits: civicExits(site.plans[0] ?? [], site) };
  }
  if (tower.hotel) return { what: "hotel", exits: [hotelDoor(tower.hotel.site)] };
  const { width, depth } = tower.house;
  return { what: "mall", exits: exitsOf(width, depth) };
}

/** Everything you can walk into from the street in a building. */
export function doorsOf(city: City, house: House): Unit[] {
  const tower = towerOf(city, house);
  const shops = unitsOf(city, house);
  return tower ? [...levelsOf(tower).slice(0, 1), ...shops] : shops;
}

/** The room behind a door, whatever kind of building it is in. */
export function roomOf(unit: Unit): Room {
  if (unit.mall?.bank) return bankRoom(unit);
  if (unit.mall?.civic) return civicRoom(unit);
  if (unit.mall?.warehouse) return warehouseRoom(unit);
  if (unit.mall?.den) return denRoom(unit);
  if (unit.mall?.hotel) return hotelRoom(unit);
  if (unit.mall) return mallRoom(unit);
  const room = layoutOf(unit.kind, unit.wide, unit.deep, unit.seed);
  const { corner, wide } = unit;
  if (!corner) return room;
  // At a corner that side is a shop window too.
  const walls = room.walls.flatMap((w) => {
    if (corner.left && w.a1 <= WALL + 0.01) return panesOf(w, "l", unit.kind.wall);
    if (corner.right && w.a0 >= wide - WALL - 0.01) return panesOf(w, "r", unit.kind.wall);
    return [w];
  });
  return { ...room, walls };
}
