/** The hospitals. */
import { civicDoor } from "../../shops/civic";
import type { PlacePart } from "../placepart";
import { byDoor } from "../placewords";

export const hospitals: PlacePart = {
  list: ({ hospitals, hero }) => ({
    name: "Hospitals",
    places: hospitals.map(byDoor(hero, civicDoor)),
  }),
};
