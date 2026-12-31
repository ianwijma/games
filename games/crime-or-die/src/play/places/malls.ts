/** The malls. */
import type { PlacePart } from "../placepart";
import { byFloors } from "../placewords";

export const malls: PlacePart = {
  list: ({ malls }) => ({ name: "Malls", places: malls.map(byFloors) }),
};
