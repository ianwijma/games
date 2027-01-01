/**
 * Where a cheat puts them, and nobody finds the way to: onto a container ship that sails (feedback 338). The closest one first. It has
 * no spot, so whoever asks for that hears that nothing is called that.
 */
import type { PlacePart } from "../../play/placepart";
import { farText } from "../../play/placewords";

/** How many container ships are in the list. */
const MOST_SHIPS = 3;

export const ships: PlacePart<string> = {
  list(me) {
    const places = me.cargoShips.slice(0, MOST_SHIPS).map(({ id, far }, k) => {
      return { id: `ship-${id}`, name: `Container ship ${k + 1}, on deck`, sort: farText(far) };
    });
    return { name: "Container ships", places };
  },
  own: {
    begins: ["ship-"],
    find: (_, id) => id.slice(5),
    visit: (me, id) => me.visitShip(id),
  },
};
