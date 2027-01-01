/** Where somebody can wake up: the hospitals, and the prison. That one is by its lodge: there you get in. */
import type { PlacePart } from "../../play/placepart";
import { byDoor } from "../../play/placewords";
import { civicDoor } from "../../shops/civic";

export const hospitals: PlacePart = {
  list: ({ hospitals, hero }) => ({
    name: "Hospitals",
    places: hospitals.map(byDoor(hero, civicDoor)),
  }),
};

export const prison: PlacePart = {
  list: ({ prisons, hero }) => ({
    name: "Prison",
    places: prisons
      .filter((u) => u.mall?.civic?.site.id === "prison-gate")
      .map(byDoor(hero, civicDoor)),
  }),
};
