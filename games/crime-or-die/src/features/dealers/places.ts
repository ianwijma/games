/** The cars that somebody wants today, and who buys stolen things. */
import { labelOf } from "../../play/models";
import type { Dealer } from "../../play/pads";
import type { PlacePart } from "../../play/placepart";
import { farFrom } from "../../play/placewords";
import type { World } from "../../play/world";

export const wantedCars: PlacePart<World["wanted"][number]> = {
  list: ({ wanted, hero }) => ({
    name: "Wanted cars",
    places: wanted.map(({ name, area, x, y }) => {
      const far = farFrom(hero, { x, y });
      return { id: `wanted-${name}`, name: labelOf(name), sort: `${area}, ${far}` };
    }),
  }),
  own: {
    begins: ["wanted-"],
    find: (me, id) => me.wanted.find((c) => `wanted-${c.name}` === id),
    spot: (_, { x, y }) => ({ x, y }),
    visit: (me, { x, y }) => me.visitPavement(x, y),
  },
};

/** Who buys stolen things: around the corner, and in the harbour for more. */
const BUYERS: readonly (readonly [Dealer, string])[] = [
  ["chop", "Closest chop shop, for cars and vans"],
  ["export", "Export crane, for cars"],
  ["press", "Car press, for wrecks"],
  ["loads", "Shed for lorries and machines"],
  ["dock", "Buyer of boats, at a pier"],
];
export const buyers: PlacePart<Dealer> = {
  list: () => ({
    name: "Sell what you stole",
    places: BUYERS.map(([what, name]) => ({ id: `buyer-${what}`, name })),
  }),
  own: {
    begins: ["buyer-"],
    find: (_, id) => BUYERS.find(([what]) => `buyer-${what}` === id)?.[0],
    spot: (me, what) => me.closestDealer(what),
    visit: (me, what) => me.visitDealer(what),
  },
};
