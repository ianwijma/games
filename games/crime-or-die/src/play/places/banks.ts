/** The banks. */
import { bankDoor } from "../../shops/bank";
import type { PlacePart } from "../placepart";
import { byDoor } from "../placewords";

/** How many are in the list. Further away nobody brings their cash. */
const MOST = 4;

export const banks: PlacePart = {
  list: ({ banks, hero }) => ({
    name: "Closest banks",
    places: banks.slice(0, MOST).map(byDoor(hero, bankDoor)),
  }),
};
