/**
 * The stalls in a station: coffee, something to eat, and something to read. A long kiosk is a few of them beside each other. Which
 * one is where follows from the map alone, and it goes with the colour of its roof: see `draw/stationparts.ts`.
 */
import type { Station, StationThing } from "../map/index";
import type { Goods } from "./kinds";
import { bag, drink, snack } from "./variant";

export interface Stall {
  id: string;
  name: string;
  slogan: string;
  goods: readonly Goods[];
}
export const STALLS: readonly Stall[] = [
  {
    id: "stall-coffee",
    name: "Grounds for Delay",
    slogan: "You have time. The train does not.",
    goods: [drink("Coffee, hot", 4), snack("A bun from this morning", 5)],
  },
  {
    id: "stall-snacks",
    name: "Loco Motive",
    slogan: "Everybody has one.",
    goods: [snack("Sausage roll", 5), snack("Crisps, crushed", 3), drink("Something orange", 4)],
  },
  {
    id: "stall-papers",
    name: "Paper Trail",
    slogan: "Yesterday's news. Also about you.",
    goods: [bag("Newspaper with your face in it", 3), snack("Mints", 2)],
  },
  {
    id: "stall-noodles",
    name: "Wok This Way to the Train",
    slogan: "Slurp on the move.",
    goods: [snack("Noodles in a box", 8), drink("Green tea", 4)],
  },
  {
    id: "stall-pretzels",
    name: "Twist of Fate",
    slogan: "Salty, like the other passengers.",
    goods: [snack("Pretzel", 4), snack("Pretzel with cheese", 6)],
  },
];
/** Metres of one stall in a long kiosk. */
export const STALL = 3.4;

/** Which of the stalls of a kiosk that is, `a` metres along the station. */
export function stallAt(
  { x, y }: Pick<Station, "x" | "y">,
  kiosk: Pick<StationThing, "a">,
  a: number,
): Stall {
  const long = kiosk.a[1] - kiosk.a[0];
  const count = Math.max(1, Math.round(long / STALL));
  const k = Math.min(count - 1, Math.max(0, Math.floor(((a - kiosk.a[0]) / long) * count)));
  return STALLS[Math.abs(Math.round(x + y) + k * 2) % STALLS.length] as Stall;
}
