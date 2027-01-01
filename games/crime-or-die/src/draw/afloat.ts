/** How a boat lies on the water now, and how high that lifts its seats and whoever stands on its deck. */
import type { Float } from "../drive/boat";
import { seatOf } from "../drive/boatseats";
import { APART } from "../play/height";
import type { Loose } from "../play/loose";
import { HELM, isShip, SHIP } from "../play/vessel";
import type { World } from "../play/world";
import type { Flow } from "../traffic/flow";
import { STOOL } from "./crews";
import type { Life } from "./life";
import type { Solids } from "./solids";
import { seatOn } from "./water";

/** Metres that a boat goes up and down on the water. */
export const swell = (c: Loose, clock: number): number =>
  0.05 + 0.05 * Math.sin(clock * 1.6 + c.dice * 9);
/** How a boat leans and jumps. Null: it lies flat. Under a bridge they all do, because what leans is not seen through that. */
export const lying = (c: Loose): Float | null =>
  c.float && c.h >= -APART && !isShip(c) ? c.float : null;
/** Where a boat is drawn: below a bridge you see through that bridge. */
export const waterOf = (life: Life, flow: Flow, { x, y, h }: Loose): Solids =>
  h < -APART && flow.decks.over(x, y) ? life.ghost : life.solids;
/** How a boat lies on the water, also one that nothing moves yet. */
export const liesNow = (c: Loose, clock: number) =>
  lying(c) ?? { z: c.float?.z ?? swell(c, clock), pitch: 0, roll: 0 };
/**
 * Metres that the deck somebody stands on is drawn higher than it counts: a big boat goes up and down on the waves, and a helipad lies
 * on top of it.
 */
export function liftAt({ town }: World, x: number, y: number, h: number, clock: number): number {
  const on = town.systems.ships.under(x, y, h);
  if (!on || isShip(on.car)) return 0;
  const [a, b] = on.toShip(x, y);
  const { deck, bump } = on.plan;
  const { z } = seatOn(on.car, liesNow(on.car as Loose, clock), [a, b, deck]);
  return z - deck + bump(a, b);
}
/** Where the floor below a seat of a boat is now. On the big ship that is the deck at the wheel. */
export function floorOf(c: Loose, n: number, clock: number) {
  const { a, b, high } = isShip(c) ? { ...HELM, high: SHIP.deck + STOOL } : seatOf(c.vehicle, n);
  return seatOn(c, liesNow(c, clock), [a, b, high - STOOL]);
}
