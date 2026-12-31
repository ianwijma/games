/** Before the door of a shop: where somebody stands there, and how far away it is. */
import { denDoor } from "../../shops/den";
import { doorOf } from "../../shops/layout";
import type { Unit } from "../../shops/unit";

/** Where somebody stands who wants to go in or buy something, and which way they look then. */
export interface Before {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export function beforeDoor(unit: Unit): Before {
  const { door } = doorOf(unit.kind, unit.wide, unit.seed);
  return {
    x: unit.x + door * unit.ux + 2 * unit.uy,
    y: unit.y + door * unit.uy - 2 * unit.ux,
    dx: -unit.uy,
    dy: unit.ux,
  };
}

/** Metres from a spot to the front of a shop. */
export function doorTo(u: Unit, x: number, y: number): number {
  if (u.mall?.den) {
    const [ex, ey] = denDoor(u, 0);
    return Math.hypot(x - ex, y - ey);
  }
  const [dx, dy] = [x - u.x, y - u.y];
  const [a, b] = [dx * u.ux + dy * u.uy, dy * u.ux - dx * u.uy];
  const beside = a - Math.max(0, Math.min(u.wide, a));
  // A mall has doors on every side.
  return Math.hypot(beside, u.mall ? b - Math.max(0, Math.min(u.deep, b)) : b);
}
