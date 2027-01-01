/** What everybody may ask of a till: whether there is one that somebody can empty, and whether the shop is closed after that. */
import type { Unit } from "../shops/unit";
import { isWeapon } from "./supplies";

/** In the list of what is gone: this shop is closed for the day. */
export const shutKey = (u: Pick<Unit, "key">): string => `shut:${u.key}`;
/** And every shop of this mall. */
export const mallKey = ({ house }: Unit): string => `shut:mall:${house.island}:${house.index}`;
/** Whether nobody sells anything there any more. `floor`: the shop itself, or the floor of the mall it is on. */
export const isShut = (taken: ReadonlySet<string>, floor: Unit, shop: Unit): boolean =>
  taken.has(shutKey(shop)) || (floor.mall !== undefined && taken.has(mallKey(floor)));

/**
 * Whether there is a till here that somebody can empty: in a shop on the street or in a mall. Not where people work, sleep or
 * bank, and not where they sell guns: those have more of them than you.
 */
export function hasTill(floor: Unit, shop: Unit): boolean {
  const { mall } = floor;
  if (mall?.hotel || mall?.bank || mall?.civic || mall?.warehouse || mall?.den) return false;
  // A lift is no shop, and neither is a floor of a mall.
  const { goods } = shop.kind;
  return goods.some((g) => g.price > 0) && !goods.some((g) => isWeapon(g.does));
}
