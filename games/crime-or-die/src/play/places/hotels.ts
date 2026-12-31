/** The hotels. Which of them are the closest changes while they walk. */
import type { PlacePart } from "../placepart";
import { byFloors } from "../placewords";

export const hotels: PlacePart = {
  list: ({ hotels }) => ({ name: "Closest hotels", places: hotels.map(byFloors) }),
};
