/** The boat of the team, and where others lie. */
import type { PlacePart } from "../../play/placepart";
import { farFrom, farText } from "../../play/placewords";
import { visitBoat, visitMarina } from "../../play/world/visits";

export const ownBoat: PlacePart<true> = {
  list: ({ ownBoat, hero }) => ({
    name: "Your boat",
    places: (ownBoat ? [ownBoat] : []).map(({ name, x, y }) => {
      return { id: "own-boat", name, sort: farFrom(hero, { x, y }) };
    }),
  }),
  own: {
    begins: ["own-boat"],
    // Also without one: then it has no spot, and is no building either.
    find: (_, id) => (id === "own-boat" ? true : undefined),
    spot: (me) => me.ownBoat,
    visit(me) {
      const { ownBoat: boat } = me;
      return boat ? me.visitSpot(boat.x, boat.y) : false;
    },
  },
};

const MOST_MARINAS = 3;
/** The places with many boats first, and then single ones close by (feedback 291). */
export const boats: PlacePart<{ marina: number } | { boat: string }> = {
  list: (me) => ({
    name: "Boats",
    places: [
      ...me.marinas.slice(0, MOST_MARINAS).map(({ n, name, left, far }) => {
        return { id: `marina-${n}`, name: `${name}, ${left} boats`, sort: farText(far) };
      }),
      ...me.boats().map(({ key, label, x, y }) => {
        return { id: `boat-${key}`, name: label, sort: farFrom(me.hero, { x, y }) };
      }),
    ],
  }),
  own: {
    begins: ["boat-", "marina-"],
    find: (_, id) =>
      id.startsWith("boat-") ? { boat: id.slice(5) } : { marina: Number(id.slice(7)) },
    spot: (me, one) => ("boat" in one ? me.boatAt(one.boat) : me.marinaAt(one.marina)),
    visit: (me, one) => ("boat" in one ? visitBoat(me, one.boat) : visitMarina(me, one.marina)),
  },
};
