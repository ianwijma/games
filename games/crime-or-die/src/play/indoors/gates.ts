/** The big door of a warehouse, that somebody opens from inside by its chain. No screen. */
import type { Unit } from "../../shops/unit";
import { carOf } from "../guest";
import type { Indoors } from "../indoors";

/** How close to the chain of a big door. */
const CHAIN = 1.3;

/** The big door that they could open here, by the chain that hangs beside it. */
export function gateHere(me: Indoors): Unit | null {
  const { hero } = me;
  const shop = me.inside ?? me.holes.hole;
  const depot = shop?.room.halls?.depot;
  if (!shop || !depot || carOf(hero) || hero.down > 0) return null;
  const p = shop.toRoom(hero.x, hero.y);
  if (Math.hypot(p.a - depot.chain.a, p.b - depot.chain.b) > CHAIN) return null;
  // In a job it takes longer, and more hands: see `rules-snowday.ts` of the jobs.
  if (me.town.systems.jobs.sight(me.self)?.work) return null;
  const { taken } = me.town.stands;
  const shut = me.town.stands.roomIn(shop.unit).pieces.some((o) => o.gate && !taken.has(o.key));
  return shut ? shop.unit : null;
}
export function openGate(me: Indoors): boolean {
  const unit = gateHere(me);
  if (unit) me.town.systems.warehouses.liftGate(me.self, unit);
  return unit !== null;
}
