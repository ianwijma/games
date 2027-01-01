/** Who is on the deck of a container ship, and whether two can see each other there. Its crew asks that, and so does the job on one. No screen. */
import { crosses } from "./crosses";
import { carOf, type Guest } from "./guest";
import { BOX, HOUSE, SHIP, type Vessel } from "./vessel";

export type Spot = { x: number; y: number };
/** In metres of the ship. */
export type OnDeck = { a: number; b: number };

/** Whether somebody who plays is on that ship: on its deck, or at its wheel. */
export function isAboard(ship: Vessel, { hero }: Guest): boolean {
  if (hero.car === ship.car) return true;
  return !carOf(hero) && hero.h > SHIP.deck - 1.5 && ship.holds(hero.x, hero.y, 1.5);
}
/** The same for two spots in metres of the ship. `more`: metres that somebody needs to get past a corner. */
export function isOpen(ship: Vessel, from: OnDeck, to: OnDeck, more = 0): boolean {
  const { a0, a1, b0, b1 } = HOUSE;
  if (crosses({ a0: a0 - more, a1: a1 + more, b0: b0 - more, b1: b1 + more }, from, to)) {
    return false;
  }
  const [l, w] = [BOX.long / 2 + more, BOX.wide / 2 + more];
  return !ship.stacks.some(({ a, b }) =>
    crosses({ a0: a - l, a1: a + l, b0: b - w, b1: b + w }, from, to),
  );
}
/** Whether two on its deck can see each other: past the containers, and the tower. */
export function isClear(ship: Vessel, p: Spot, q: Spot): boolean {
  const [[pa, pb], [qa, qb]] = [ship.toShip(p.x, p.y), ship.toShip(q.x, q.y)];
  return isOpen(ship, { a: pa, b: pb }, { a: qa, b: qb });
}
