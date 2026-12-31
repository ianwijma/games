/** The prison, by its lodge: that is where you get in. */
import { civicDoor } from "../../shops/civic";
import type { PlacePart } from "../placepart";
import { byDoor } from "../placewords";

export const prison: PlacePart = {
  list: ({ prisons, hero }) => ({
    name: "Prison",
    places: prisons
      .filter((u) => u.mall?.civic?.site.id === "prison-gate")
      .map(byDoor(hero, civicDoor)),
  }),
};
