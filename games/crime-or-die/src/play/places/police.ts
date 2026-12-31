/** The police stations. */
import { civicDoor } from "../../shops/civic";
import type { PlacePart } from "../placepart";
import { byDoor } from "../placewords";

export const stations: PlacePart = {
  list: ({ stations, hero }) => ({
    name: "Police stations",
    places: stations.map(byDoor(hero, civicDoor)),
  }),
};
