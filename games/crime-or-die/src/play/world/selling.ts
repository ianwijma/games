/** Who buys the car or the boat that they sit in, and what is on it. What they pay: `dealers.ts`. No screen. */
import { speedOf } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import type { Pad } from "../dealers";
import type { World } from "../world";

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
    const paid = me.town.unloads(car, sale.pad);
    if (paid === null) return false;
    me.earned(paid);
    me.town.flash("money", hero.x, hero.y, 2);
    return true;
  }
  if (!car || !sale || sale.price === null || !me.getOut()) return false;
  const price = me.town.sell(car, sale.pad);
  if (price === null) return false;
  // Who buys a boat gives them a hand onto the pier.
  if (sale.pad.foot) Object.assign(hero, { ...sale.pad.foot, h: 0, z: 0, v: 0, swims: false });
  me.earned(price);
  me.town.flash("money", hero.x, hero.y, 2);
  return true;
}
