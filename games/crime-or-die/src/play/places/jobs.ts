/** Who has a job for the group today. */
import { JOBS } from "../joblist";
import type { PlacePart } from "../placepart";
import { farFrom } from "../placewords";
import type { World } from "../world";

export const givers: PlacePart<World["givers"][number]> = {
  list: ({ givers, hero }) => ({
    name: "Jobs of today",
    places: givers.map(({ id, name, x, y }) => {
      const far = farFrom(hero, { x, y });
      return { id: `giver-${id}`, name: `${name}: ${JOBS[id].name}`, sort: far };
    }),
  }),
  own: {
    begins: ["giver-"],
    find: (me, id) => me.givers.find((g) => `giver-${g.id}` === id),
    spot: (_, { x, y }) => ({ x, y }),
    // Before them, and not on top of them.
    visit: (me, { x, y, dx, dy }) => me.visitPavement(x + dx, y + dy),
  },
};
