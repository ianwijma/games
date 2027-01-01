/**
 * Somebody in a warehouse or a yard: the big door that they open from inside by its chain, and supplies that they put on a truck that stands
 * close by. What the town does then: `play/warehouses.ts`. No screen.
 */
import { speedOf } from "../../drive/car";
import { carOf } from "../../play/guest";
import type { Indoors } from "../../play/indoors";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { World } from "../../play/world";
import type { Unit } from "../../shops/unit";
import { AT_HAND, bedOf, hasRoom, stockOf, TRUCK_NEAR } from "./rules-stock";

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

// --- Supplies out of a yard: see `stock.ts` ---

/** What they can put on a truck that stands close by. Null: there is nothing here, or no truck with room. */
export function stockHere(me: World): { k: Kerb; car: Loose; label: string } | null {
  const { hero, town } = me;
  if (carOf(hero) || me.away || hero.down > 0 || hero.z > 0 || hero.swims) return null;
  const { city } = me.flow;
  let [best, least] = [null as { k: Kerb; name: string } | null, AT_HAND as number];
  for (const k of me.near.kerbs) {
    const far = Math.hypot(k.x - hero.x, k.y - hero.y);
    if (far >= least || !k.key.startsWith("spot:") || Math.abs(k.h - hero.h) > 1) continue;
    const name = town.stands.taken.has(k.key) ? null : stockOf(city, k.key);
    if (name) [best, least] = [{ k, name }, far];
  }
  if (!best) return null;
  const { k, name } = best;
  const away = (c: Loose) => Math.hypot(c.x - k.x, c.y - k.y);
  const [car] = me.loose
    .filter((c) => hasRoom(c) && speedOf(c) < 1 && away(c) < TRUCK_NEAR && !town.isHeld(c))
    .sort((a, b) => away(a) - away(b));
  if (!car) return null;
  const { load = 0, vehicle } = car;
  return { k, car, label: `Load the ${name}: ${load + 1} of ${bedOf(vehicle)}` };
}
export function loadsUp(me: World): boolean {
  const here = me.stockHere();
  return here !== null && me.town.systems.warehouses.loadsUp(me, here.k, here.car);
}
