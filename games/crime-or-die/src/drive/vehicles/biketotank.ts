/** The mixed end of `VEHICLES`, in `drive/vehicles.ts`, from a scooter to a tank. The order counts: read there why nobody can add one. */
import { make, type Vehicle } from "./kind";

/**
 * Two bikes, an ice cream van, buses, a digger, a fuel truck, a tram, the FBI and the army: the last stretch of `VEHICLES`. **Never sort or
 * split it:** the place of each is its number.
 */
export const BIKE_TO_TANK: Vehicle[] = [
  make(
    "zizzer",
    "Zizzer",
    "bike",
    [1.9, 0.75, 1.1],
    "scooter",
    { cream: 40, mint: 30, red: 30 },
    4,
    "low",
  ),
  make(
    "gravelgrin",
    "Gravelgrin",
    "bike",
    [2.1, 0.8, 1.1],
    "bike",
    { black: 50, red: 20, blue: 15, green: 15 },
    3,
    "mid",
  ),
  make("drippys", "Drippy's", "odd", [4.6, 1.95, 2.6], "van", { pink: 1 }, 1, "mid"),
  make("citybus", "City bus", "coach", [12, 2.55, 3.1], "bus", { orange: 1 }, 0, "mid"),
  // In a row before every big school.
  make("cheesewagon", "Cheese Wagon", "coach", [10.6, 2.5, 3], "bus", { yellow: 1 }, 0, "low"),
  // Stands on every building site, and somebody always leaves the key in it.
  make("moleclaw", "Moleclaw", "service", [4.2, 2.9, 3.1], "tracks", { yellow: 1 }, 0, "high"),
  // Brings petrol to the filling stations. Every street has one now and then, because of what happens next.
  make(
    "slosher",
    "Slosher",
    "truck",
    [8.6, 2.5, 3.3],
    "truck",
    { silver: 35, white: 25, red: 25, orange: 15 },
    3.4,
    "high",
  ),
  // One car of a tram that left its rails. Nobody drives it any more.
  make("tramcar", "Tram", "coach", [10.3, 2.5, 3.6], "derailed", { orange: 1 }, 0, "low"),
  // Only comes when somebody has heat 4.
  make("patrol-fbi", "FBI car", "emergency", [5.2, 1.95, 1.8], "police", { black: 1 }, 0, "low"),
  // And this one at heat 6, with six soldiers in it.
  make(
    "army-carrier",
    "Army carrier",
    "emergency",
    [7.2, 2.9, 2.7],
    "armour",
    { olive: 1 },
    0,
    "high",
  ),
  // Comes at heat 6 too, or out of the garage of a safehouse. It is as big as fits in there.
  make("army-tank", "Tank", "emergency", [7, 3.2, 2.4], "tank", { olive: 1 }, 0, "high"),
];
