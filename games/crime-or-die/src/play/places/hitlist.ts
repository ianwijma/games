/** What is still to do of their own jobs of today. */
import { goalOf } from "../hitlist";
import type { PlacePart } from "../placepart";
import { farFrom } from "../placewords";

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
