/** The safehouses. */
import type { PlacePart } from "../../play/placepart";
import { byDoor } from "../../play/placewords";
import { denDoor } from "../../shops/den";

export const safehouses: PlacePart = {
  list: ({ dens, hero }) => ({
    name: "Safehouses",
    places: dens.map(byDoor(hero, (u) => denDoor(u))),
  }),
};
