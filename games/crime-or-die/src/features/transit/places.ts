/** The closest stop of everything that drives by a timetable, and the airport. */
import type { System } from "../../map/types";
import type { PlacePart } from "../../play/placepart";
import { visitAirport, visitStop } from "../../play/world/visits";

const STOPS: readonly (readonly [System, string])[] = [
  ["bus", "Bus"],
  ["tram", "Tram"],
  ["metro", "Metro"],
  ["express", "Elevated train"],
  ["train", "Train to another island"],
];

export const stops: PlacePart<System | "airport"> = {
  list: (me) => ({
    name: "Closest stop",
    places: [
      // Not every map has a railway.
      ...STOPS.filter(([system]) => system !== "train" || me.railway).map(([system, name]) => {
        return { id: `stop-${system}`, name };
      }),
      { id: "airport", name: "Airport" },
    ],
  }),
  own: {
    begins: ["stop-", "airport"],
    find: (_, id) =>
      id === "airport" ? id : STOPS.find(([system]) => `stop-${system}` === id)?.[0],
    spot(me, to) {
      const { x, y } = me.hero;
      return to === "airport" ? me.airportSpot() : (me.travels?.closest(to, x, y) ?? null);
    },
    visit: (me, to) => (to === "airport" ? visitAirport(me) : visitStop(me, to)),
  },
};
