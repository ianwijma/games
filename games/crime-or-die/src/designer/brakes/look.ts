/** Every machine with "No Brakes" on it has a street and a car of its own. They only change how it looks. Pure. */
import { type CarLook, DAY, DESERT, DUSK, NIGHT, type RoadLook, SNOW, TABLE } from "@games/road";
import type { BrakesView, Machine } from "../../casino/brakesview";

type Street = readonly [name: string, look: RoadLook];
type Car = readonly [name: string, look: CarLook];
export const STREETS: readonly Street[] = [
  ["Dusk street", DUSK],
  ["Night motorway", NIGHT],
  ["Desert road", DESERT],
  ["Hill road", DAY],
  ["Snow pass", SNOW],
  ["The table", TABLE],
];
type Paint = `#${string}`;
const car = (name: string, body: CarLook["body"], paint: Paint, second: Paint): Car => [
  name,
  { body, paint, second },
];
/** What they are called stands on the screen before a drive: a stolen police car needs that. */
export const CARS: Readonly<Record<Machine, readonly Car[]>> = {
  cabinet: [
    car("Wedge", "wedge", "#ff8a2b", "#f4f1ea"),
    car("Taxi", "taxi", "#f6c431", "#fff3c4"),
    car("Muscle", "muscle", "#93d13a", "#20222c"),
    car("Stolen police car", "borrowed", "#f0f2f7", "#262a36"),
    car("Pizza car", "pizza", "#d63a2c", "#ffce54"),
    car("Hot rod", "hotrod", "#5b2a90", "#ff4a2e"),
    car("Beach day", "beach", "#ff7fa8", "#39c2c9"),
  ],
  // You sit in it, so it is something to sit in.
  seat: [
    car("Racer", "racer", "#2f5fd0", "#ffd23c"),
    car("Go-kart", "kart", "#ff5338", "#f4f1ea"),
    car("Rally", "rally", "#2a5fd8", "#ff5a3c"),
    car("Dune buggy", "buggy", "#39b7c9", "#ff5d8f"),
  ],
  // The paint of the four seats next to each other, as `racers` in `draw/games/brakes.ts`.
  seats: [
    car("Red racer", "racer", "#d8372f", "#f4f1ea"),
    car("Blue racer", "racer", "#2f6fd8", "#f4f1ea"),
    car("Yellow racer", "racer", "#f0c83c", "#d8372f"),
    car("Green racer", "racer", "#3caa5a", "#f4f1ea"),
  ],
  bike: [
    car("You and the dog", "sidecar", "#c2302c", "#f3e6c8"),
    car("You and the dog", "sidecar", "#2f7f86", "#ffd23c"),
    car("You and the dog", "sidecar", "#3a3f52", "#ff8a2b"),
  ],
};
const pick = <T>(all: readonly T[], n: number): T => all[n % all.length] as T;
type Own = Pick<BrakesView, "machine" | "look" | "seat">;

export const streetOf = ({ look }: Own): Street => pick(STREETS, look);
export const carOf = ({ machine, look, seat }: Own): Car =>
  pick(CARS[machine], machine === "seats" ? seat : Math.floor(look / STREETS.length));
