/** What is still to do of their own jobs of today. */
import type { PlacePart } from "../../play/placepart";
import { farFrom } from "../../play/placewords";
import { goalOf } from "./rules";

export const hitList: PlacePart<NonNullable<ReturnType<typeof goalOf>>> = {
  list: ({ hits, hero }) => ({
    name: "Your hit list",
    places: hits.flatMap((hit, k) => {
      const goal = goalOf(hit);
      if (!goal) return [];
      return [{ id: `hit-${k}`, name: goal.name, sort: farFrom(hero, goal) }];
    }),
  }),
  own: {
    begins: ["hit-"],
    find(me, id) {
      const hit = me.hits.find((_, k) => `hit-${k}` === id);
      return (hit && goalOf(hit)) ?? undefined;
    },
    spot: (_, { x, y }) => ({ x, y }),
    visit: (me, { x, y }) => me.visitPavement(x, y),
  },
};
