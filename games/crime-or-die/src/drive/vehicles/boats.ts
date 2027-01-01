/**
 * Everything that floats. Each list is a group of `FLEET` in `drive/vehicles.ts`, and the order counts. **Only the last group of `FLEET` may
 * grow: a new boat goes in a group of its own behind it.** One more in a list here gives all that stands behind it another number.
 */
import { type ColourName, make, type Vehicle } from "./kind";

/** What lies at the piers. Not in `VEHICLES`, because it belongs on no road. */
export const FLOATS: Vehicle[] = [
  make(
    "bobber",
    "Bobber",
    "boat",
    [4.8, 1.9, 0.9],
    "dinghy",
    // No colour more often than one in five, or two of the same lie side by side all the time (feedback 298).
    {
      ...{ orange: 12, white: 14, mint: 12, grey: 9, yellow: 12, red: 10, blue: 10, teal: 9 },
      ...{ green: 7, cream: 7, wine: 6 },
    },
    4,
    "low",
  ),
  make(
    "splashback",
    "Splashback",
    "boat",
    [7, 2.4, 1.3],
    "motorboat",
    {
      ...{ white: 15, red: 13, navy: 12, teal: 10, amber: 10, sky: 9, black: 8, orange: 8 },
      ...{ violet: 5, green: 5, cream: 5 },
    },
    4,
    "mid",
  ),
  make(
    "aquaholic",
    "Aquaholic",
    "boat",
    [8.4, 2.9, 2.6],
    "cruiser",
    {
      ...{ white: 19, navy: 15, cream: 11, wine: 11, teal: 11, sky: 10, green: 8, black: 8 },
      ...{ red: 7 },
    },
    2,
    "high",
  ),
];
/**
 * And what never lies at a pier: a ship full of containers, see `play/vessel.ts`, and a boat of the police, see
 * `features/police/rules-cutters.ts`.
 */
export const SHIPS: Vehicle[] = [
  make(
    "debtor",
    "Container ship",
    "boat",
    [106, 22, 14],
    "boxship",
    { rust: 30, navy: 30, black: 20, teal: 20 },
    0,
    "high",
  ),
  // White of the police, black of the FBI.
  make(
    "patrol-boat",
    "Patrol boat",
    "boat",
    [7.8, 2.6, 2.2],
    "patrolboat",
    { white: 1, black: 1 },
    0,
    "mid",
  ),
  // They sail their round, until somebody takes one: see `traffic/rounds.ts`. Their paint follows from their dice.
  make("knot-guilty", "Knot Guilty", "boat", [10, 3.2, 3], "yacht", { white: 1 }, 0, "mid"),
  make("pushover", "Pushover", "boat", [13, 5, 4.7], "tug", { navy: 1 }, 0, "high"),
  make("reel-deal", "Reel Deal", "boat", [16, 5, 4.5], "trawler", { blue: 1 }, 0, "high"),
  make("ferrywell", "Ferrywell", "boat", [34, 10, 7], "ferry", { white: 1 }, 0, "high"),
  make("dead-weight", "Dead Weight", "boat", [38, 7.5, 4.5], "barge", { grey: 1 }, 0, "high"),
];
const LOUD: Partial<Record<ColourName, number>> = {
  ...{ red: 20, blue: 20, yellow: 20, teal: 15, orange: 15, violet: 10 },
};
/** Boats that race (row 470). They lie where the races are, and nowhere else. */
export const RACERS: Vehicle[] = [
  make("tunnel-vision", "Tunnel Vision", "boat", [5.6, 2.1, 1.2], "tunnel", LOUD, 0, "high"),
  make(
    "sea-ya",
    "Sea Ya",
    "boat",
    [12, 2.5, 1.7],
    "gofast",
    { yellow: 25, red: 20, white: 20, black: 20, orange: 15 },
    0,
    "high",
  ),
  make("shallow-grave", "Shallow Grave", "boat", [4, 1.7, 1.6], "sprint", LOUD, 0, "mid"),
  make("jet-lag", "Jet Lag", "boat", [3.3, 1.25, 1.1], "jetski", LOUD, 0, "low"),
];
/** The big ones of who is rich (feedback 300 and 301). They lie in the harbours of `map/quays.ts`. */
export const YACHTS: Vehicle[] = [
  make(
    "liquid-asset",
    "Liquid Asset",
    "boat",
    [17, 4.8, 4.8],
    "motoryacht",
    { white: 30, navy: 25, black: 20, silver: 15, wine: 10 },
    0,
    "high",
  ),
  make(
    "tax-haven",
    "Tax Haven",
    "boat",
    [58, 11, 14],
    "superyacht",
    { white: 45, navy: 30, black: 25 },
    0,
    "high",
  ),
];
/** The ferry that sails by a timetable (row 495): see `traffic/ferries.ts`. Nobody finds one at a pier. */
export const FERRIES: Vehicle[] = [
  make("godmother", "Ferry Godmother", "boat", [62, 17, 9], "fastferry", { white: 1 }, 0, "high"),
];
