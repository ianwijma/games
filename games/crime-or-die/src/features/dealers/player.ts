/**
 * Who buys the car or the boat that they sit in, and what is on it. And straight to the closest one of a kind, to try it. What they pay:
 * `dealers.ts`. No screen.
 */
import { speedOf } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import type { Dealer, Pad } from "../../play/pads";
import type { World } from "../../play/world";

/** Who would buy the car they sit in, on whose mat they stand still: the price, or why not. */
export function saleHere(
  me: World,
): { pad: Pad; price: number | null; label: string; load?: true } | null {
  const { car } = me.hero;
  // A boat has no brakes, so it never lies quite still.
  if (!car || speedOf(car) > (isBoat(car) ? 2.5 : 1)) return null;
  const pad = me.dealers.at(car);
  if (!pad || me.dealers.on(pad)) return null;
  // First what is on it, and then they can still sell the truck.
  const load = me.dealers.loadOf(pad, car);
  if (load !== null) {
    const label = `Sell the ${car.load} on it for $${load.toLocaleString("en")}`;
    return { pad, price: load, label, load: true };
  }
  const offer = me.dealers.offer(pad, car);
  if ("no" in offer) return { pad, price: null, label: offer.no };
  const verb = pad.what === "press" ? "Crush it" : pad.what === "export" ? "Ship it" : "Sell it";
  return { pad, price: offer.price, label: `${verb} for $${offer.price.toLocaleString("en")}` };
}
export function sell(me: World): boolean {
  const { hero } = me;
  const { car } = hero;
  const sale = me.sale();
  if (car && sale?.load) {
    const paid = me.town.systems.dealers.unloads(car, sale.pad);
    if (paid === null) return false;
    me.earned(paid);
    me.town.flash("money", hero.x, hero.y, 2);
    return true;
  }
  if (!car || !sale || sale.price === null || !me.getOut()) return false;
  const price = me.town.systems.dealers.sell(car, sale.pad);
  if (price === null) return false;
  // Who buys a boat gives them a hand onto the pier.
  if (sale.pad.foot) Object.assign(hero, { ...sale.pad.foot, h: 0, z: 0, v: 0, swims: false });
  me.earned(price);
  me.town.flash("money", hero.x, hero.y, 2);
  return true;
}

/** The mat of the closest buyer of a kind, more than `beyond` metres away. */
export function closestDealer(me: World, what: Dealer, beyond: number): Pad | null {
  const { hero } = me;
  const far = (p: Pad) => Math.hypot(p.x - hero.x, p.y - hero.y);
  const [pad] = me.dealers.all
    .filter((p) => p.what === what && far(p) > beyond)
    .sort((p, q) => far(p) - far(q));
  return pad ?? null;
}
/** Puts them on foot beside the closest buyer of a kind, with something to sell close by. */
export function visitDealer(me: World, what: Dealer): boolean {
  const pad = me.closestDealer(what, 25);
  if (!pad) return false;
  if (pad.foot) {
    me.send({ ...pad.foot, dx: -pad.dx, dy: -pad.dy });
    return true;
  }
  // Further back from a chop shop is the street.
  const back = what === "chop" ? 3 : 9;
  me.send({ x: pad.x - pad.dx * back, y: pad.y - pad.dy * back, dx: pad.dx, dy: pad.dy });
  return true;
}
