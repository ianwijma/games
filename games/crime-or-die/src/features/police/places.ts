/** The police stations. */
import type { PlacePart } from "../../play/placepart";
import { byDoor } from "../../play/placewords";
import { civicDoor } from "../../shops/civic";

export const stations: PlacePart = {
  list: ({ stations, hero }) => ({
    name: "Police stations",
    places: stations.map(byDoor(hero, civicDoor)),
  }),
};
