/** Where the ferry leaves. Two of them, the closest one first: it takes cars too, so it stands apart from the stops. */
import type { PlacePart } from "../../play/placepart";
import { farText } from "../../play/placewords";
import type { World } from "../../play/world";

export const ferries: PlacePart<World["landings"][number]> = {
  list: ({ landings, hero }) => ({
    name: "Ferry, for you and your car",
    places: (landings ?? [])
      .map((l) => ({ ...l, far: Math.hypot(l.x - hero.x, l.y - hero.y) }))
      .sort((a, b) => a.far - b.far)
      .map(({ n, to, far }) => {
        return { id: `ferry-${n}`, name: `Ferry to ${to}`, sort: farText(far) };
      }),
  }),
  own: {
    begins: ["ferry-"],
    find: (me, id) => me.landings.find((l) => `ferry-${l.n}` === id),
    spot: (_, { x, y }) => ({ x, y }),
    visit: (me, { x, y }) => me.visitSpot(x, y),
  },
};
