/**
 * A shop made from another one: it says only what is different. The chains, the family shops, the high-end
 * shops and the bottle shops are all made this way.
 */
import type { Effect, Goods, Rgb, ShopKind } from "./kinds";

export type Variant = Partial<Omit<ShopKind, "id" | "name" | "slogan" | "sign" | "goods">> &
  Pick<ShopKind, "id" | "name" | "slogan" | "sign" | "goods"> & {
    /** The shop it is made from. */
    like: string;
  };

/** `often`: how much more it opens than its zones say. */
export function made(list: readonly Variant[], own: readonly ShopKind[], often: number) {
  return list.map(({ like, ...rest }): ShopKind => {
    const base = own.find((k) => k.id === like) as ShopKind;
    const kind: ShopKind = { ...base, ...rest };
    const zones = Object.entries(kind.zones).map(([zone, w]) => [zone, w * often]);
    return { ...kind, zones: Object.fromEntries(zones) };
  });
}

const sell =
  (does: Effect) =>
  (name: string, price: number): Goods => ({ name, price, does });
export const [snack, bag, drink, wear, pants, shoes, cure] = [
  sell("snack"),
  sell("bag"),
  sell("coffee"),
  sell("clothes"),
  sell("trousers"),
  sell("shoes"),
  sell("cure"),
];
export const WHITE: Rgb = [250, 250, 250];
export const BLACK: Rgb = [20, 20, 24];
