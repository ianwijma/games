/** The shops by kind, the same in every city, and the food carts. */
import { VENDORS } from "../../shops/carts";
import { SHOP_KINDS } from "../../shops/kinds";
import { GROUPS, sortOf } from "../../shops/sorts";
import type { PlaceGroup, PlacePart } from "../placepart";

const SHOPS: readonly PlaceGroup[] = GROUPS.map(([name, sorts]) => ({
  name,
  // In the order of the words, so all gun shops come before the army surplus.
  places: sorts.flatMap((sort) =>
    SHOP_KINDS.filter((kind) => sortOf({ kind }) === sort).map(({ id, name: own }) => {
      return { id, name: own, sort };
    }),
  ),
}));
/** Each group of them. The guns stand higher in the list than the others. */
export const [guns, ...shops] = SHOPS.map((group): PlacePart => ({ list: () => group })) as [
  PlacePart,
  ...PlacePart[],
];

export const carts: PlacePart<string> = {
  list: () => ({ name: "Food carts", places: VENDORS.map(({ id, name }) => ({ id, name })) }),
  own: {
    begins: ["cart-"],
    find: (_, id) => id,
    spot: (me, id) => me.cartSpot(id),
    visit: (me, id) => Boolean(me.visitCart(id)),
  },
};
