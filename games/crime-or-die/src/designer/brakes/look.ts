/** Every machine with "No Brakes" on it has a street and a car of its own. They only change how it looks. Pure. */
import { type CarLook, DAY, DESERT, DUSK, NIGHT, type RoadLook, SNOW, TABLE } from "@games/road";
import type { BrakesView, Machine } from "../../casino/brakes";

export const STREETS: readonly (readonly [name: string, look: RoadLook])[] = [
  ["Dusk street", DUSK],
  ["Night motorway", NIGHT],
  ["Desert road", DESERT],
  ["Hill road", DAY],
  ["Snow pass", SNOW],
  ["The table", TABLE],
];
type Paint = `#${string}`;
const car = (body: CarLook["body"], paint: Paint, second: Paint): CarLook => ({
  ...{ body, paint, second },
});
export const CARS: Readonly<Record<Machine, readonly CarLook[]>> = {
  cabinet: [
    car("wedge", "#ff8a2b", "#f4f1ea"),
    car("taxi", "#f6c431", "#fff3c4"),
    car("muscle", "#93d13a", "#20222c"),
    car("borrowed", "#f0f2f7", "#262a36"),
    car("pizza", "#d63a2c", "#ffce54"),
    car("hotrod", "#5b2a90", "#ff4a2e"),
    car("beach", "#ff7fa8", "#39c2c9"),
  ],
  // You sit in it, so it is something to sit in.
  seat: [
    car("racer", "#2f5fd0", "#ffd23c"),
    car("kart", "#ff5338", "#f4f1ea"),
    car("rally", "#2a5fd8", "#ff5a3c"),
    car("buggy", "#39b7c9", "#ff5d8f"),
  ],
  // The paint of the four seats next to each other, as `racers` in `draw/gamethings.ts`.
  seats: [
    car("racer", "#d8372f", "#f4f1ea"),
    car("racer", "#2f6fd8", "#f4f1ea"),
    car("racer", "#f0c83c", "#d8372f"),
    car("racer", "#3caa5a", "#f4f1ea"),
  ],
  bike: [
    car("sidecar", "#c2302c", "#f3e6c8"),
    car("sidecar", "#2f7f86", "#ffd23c"),
    car("sidecar", "#3a3f52", "#ff8a2b"),
  ],
};
const pick = <T>(all: readonly T[], n: number): T => all[n % all.length] as T;
type Own = Pick<BrakesView, "machine" | "look" | "seat">;

export const streetOf = ({ look }: Own) => pick(STREETS, look);
export const carOf = ({ machine, look, seat }: Own): CarLook =>
  pick(CARS[machine], machine === "seats" ? seat : Math.floor(look / STREETS.length));
