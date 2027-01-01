/** Where somebody can wake up: the hospitals, and the prison. That one is by its lodge: there you get in. */
import { civicDoor } from "../../shops/civic";
import type { PlacePart } from "../placepart";
import { byDoor } from "../placewords";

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
