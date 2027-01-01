/**
 * What somebody stands on out at sea, and whether that is still there. A boat that is tied to nothing any more. And somebody who drives
 * through a food cart. How a pier breaks is in `features/rafts/rules.ts`. No screen.
 */
import type { Cart } from "../../shops/carts";
import type { Guest } from "../guest";
import type { Loose } from "../loose";
import type { Town } from "../town";
import type { Floating } from "../vessel";
import { SMASHED } from "./rubble";

export type Spot = { x: number; y: number };

/** Whether that is still a ship, or a part of a pier, that somebody can stand on. */
export function isAfloat(town: Town, on: Floating): boolean {
  return (
    (town.systems.ships.decks as Floating[]).includes(on) ||
    (town.systems.rafts.all as Floating[]).includes(on)
  );
}
/** What a boat was tied to is gone. */
export function slips(town: Town, car: Loose) {
  for (const [who, own] of town.moored) if (own === car) town.moored.delete(who);
  car.moor = null;
}

/** Somebody drives through a food cart. */
export function trample(
  town: Town,
  { key, x, y }: Cart,
  vx: number,
  vy: number,
  by: Guest | null = null,
) {
  if (!town.flow.carts.smashed.has(key)) town.rubble(by, "cart", SMASHED.cart, x, y);
  town.stands.smashCart(key, x, y);
  for (const made of ["wood", "metal", "bags"]) {
    town.show({ kind: "shatter", x, y, h: 0, vx, vy, made });
  }
  town.flash("shout", x, y);
}
