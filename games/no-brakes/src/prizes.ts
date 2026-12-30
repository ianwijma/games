/** Cars and streets, and how far you have to drive in all before one is yours. They change the look and never the rules. */
import { type CarLook, DAY, DESERT, DUSK, NIGHT, type RoadLook, SNOW, TABLE } from "@games/road";

export interface Car {
  id: string;
  name: string;
  look: CarLook;
  /** Metres that you drove in all. */
  at: number;
}
export interface Street {
  id: string;
  name: string;
  look: RoadLook;
  at: number;
}

type Paint = `#${string}`;
/** The name of its model is the name that is kept, unless `id` says something else. */
const car = (
  at: number,
  name: string,
  body: CarLook["body"],
  [paint, second]: readonly [Paint, Paint],
  more: { id?: string; shines?: boolean } = {},
): Car => {
  const { id = body, shines } = more;
  return { id, name, at, look: { body, paint, second, ...(shines && { shines }) } };
};

/**
 * Something new every few drives, and further apart as you go. Once a car is on this list its distance
 * only goes down: nobody loses what they have.
 */
export const CARS: readonly Car[] = [
  car(0, "Wedge", "wedge", ["#ff8a2b", "#f4f1ea"]),
  car(750, "Bubble", "bubble", ["#7fd0c4", "#f7ead0"]),
  car(1_500, "Taxi", "taxi", ["#f6c431", "#fff3c4"]),
  car(2_500, "Pizza car", "pizza", ["#d63a2c", "#ffce54"]),
  car(4_000, "Farm pickup", "pickup", ["#3f8f6a", "#e9dcc0"]),
  car(5_500, "Beach day", "beach", ["#ff7fa8", "#39c2c9"]),
  car(9_500, "Muscle", "muscle", ["#93d13a", "#20222c"]),
  car(11_000, "Ladybird", "ladybird", ["#e8392d", "#16141a"]),
  car(13_000, "Grandpa", "oldtimer", ["#a5302f", "#33202a"]),
  car(15_000, "Rally", "rally", ["#2a5fd8", "#ff5a3c"]),
  car(20_000, "Dune buggy", "buggy", ["#39b7c9", "#ff5d8f"]),
  car(22_500, "Stolen police car", "borrowed", ["#f0f2f7", "#262a36"]),
  car(25_000, "Bathtub", "bathtub", ["#f4f7fb", "#d6a545"]),
  car(27_500, "Fire engine", "fire", ["#dc2f22", "#ffe14d"]),
  car(33_000, "Hot rod", "hotrod", ["#5b2a90", "#ff4a2e"]),
  car(35_500, "Cheese", "cheese", ["#ffcf45", "#dd9a1e"]),
  car(37_500, "Go-kart", "kart", ["#ff5338", "#f4f1ea"]),
  car(39_500, "Tractor", "tractor", ["#3fa244", "#ffd23c"]),
  car(42_000, "Racer", "racer", ["#2f5fd0", "#ffd23c"]),
  car(48_500, "Sleigh", "sleigh", ["#c92b2b", "#ffd45a"]),
  car(52_000, "Shark", "shark", ["#6c8fb0", "#eef3f7"]),
  car(56_000, "Wind-up", "toy", ["#e2574c", "#8fd3c8"]),
  car(60_000, "Living room", "sofa", ["#3fa08e", "#f0a53a"]),
  car(64_500, "Monster", "monster", ["#2f9ee0", "#ff5a2a"]),
  car(69_000, "Little train", "train", ["#2f8a57", "#cf3a2e"]),
  car(79_000, "Lucky dice", "dice", ["#f4f1ea", "#cf2f2f"]),
  car(83_000, "UFO", "ufo", ["#a7b3cc", "#6fe3a0"]),
  car(87_500, "Cat", "cat", ["#f59035", "#b9571c"]),
  car(92_000, "Rocket", "rocket", ["#f1f3f8", "#e23a30"]),
  car(100_000, "Gold wedge", "wedge", ["#ffc83d", "#7a4b10"], { id: "gold", shines: true }),
];
export const STREETS: readonly Street[] = [
  { id: "dusk", name: "Dusk street", at: 0, look: DUSK },
  { id: "night", name: "Night motorway", at: 8_000, look: NIGHT },
  { id: "desert", name: "Desert road", at: 17_500, look: DESERT },
  { id: "day", name: "Hill road", at: 30_000, look: DAY },
  { id: "snow", name: "Snow pass", at: 45_500, look: SNOW },
  { id: "table", name: "The table", at: 75_000, look: TABLE },
];

export const carOf = (id: string): Car => CARS.find((x) => x.id === id) ?? (CARS[0] as Car);
export const streetOf = (id: string): Street =>
  STREETS.find((x) => x.id === id) ?? (STREETS[0] as Street);

export type Prize = { what: "car"; it: Car } | { what: "street"; it: Street };
/** Everything there is to get, the nearest first. */
export const PRIZES: readonly Prize[] = [
  ...CARS.map((it) => ({ what: "car", it }) as const),
  ...STREETS.map((it) => ({ what: "street", it }) as const),
].sort((a, b) => a.it.at - b.it.at);

/** What became yours when you went from so many metres in all to so many. */
export const between = (from: number, to: number): Prize[] =>
  PRIZES.filter(({ it }) => it.at > from && it.at <= to);
/** The next one, or null when you have everything. */
export const nextAfter = (metres: number): Prize | null =>
  PRIZES.find(({ it }) => it.at > metres) ?? null;
