/** The cars of the team that stand somewhere in the city. */
import type { PlacePart } from "../../play/placepart";
import { farFrom } from "../../play/placewords";
import type { World } from "../../play/world";

export const ownCars: PlacePart<World["ownCars"][number]> = {
  list: ({ ownCars, hero }) => ({
    name: "Your cars",
    places: ownCars.map(({ place, name, x, y }) => {
      return { id: `own-${place}`, name, sort: farFrom(hero, { x, y }) };
    }),
  }),
  own: {
    // The boat of the team begins like this too, and it has no number: see `features/boats/places.ts`.
    begins: ["own-"],
    find: (me, id) => me.ownCars.find((c) => `own-${c.place}` === id),
    spot: (_, { x, y }) => ({ x, y }),
    visit: (me, { x, y }) => me.visitPavement(x, y),
  },
};
