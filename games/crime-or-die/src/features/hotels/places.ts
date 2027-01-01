/** The hotels. Which of them are the closest changes while they walk. */
import type { PlacePart } from "../../play/placepart";
import { byFloors } from "../../play/placewords";

export const hotels: PlacePart = {
  list: ({ hotels }) => ({ name: "Closest hotels", places: hotels.map(byFloors) }),
};
