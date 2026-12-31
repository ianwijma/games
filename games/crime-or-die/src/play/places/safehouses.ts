/** The safehouses. */
import { denDoor } from "../../shops/den";
import type { PlacePart } from "../placepart";
import { byDoor } from "../placewords";

export const safehouses: PlacePart = {
  list: ({ dens, hero }) => ({
    name: "Safehouses",
    places: dens.map(byDoor(hero, (u) => denDoor(u))),
  }),
};
