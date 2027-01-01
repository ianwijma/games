/** The warehouses, by the lane before their gate. */
import type { PlacePart } from "../../play/placepart";
import { byDoor } from "../../play/placewords";
import { beforeGate } from "../../shops/warehouse";

/** How many are in the list. */
const MOST = 4;

export const warehouses: PlacePart = {
  list: ({ warehouses, hero }) => ({
    name: "Closest warehouses",
    places: warehouses.slice(0, MOST).map(byDoor(hero, (u) => beforeGate(u, 4))),
  }),
};
