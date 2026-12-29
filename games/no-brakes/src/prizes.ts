/** Cars and streets, and how far you have to drive in all before one is yours. They change the look and never the rules. */
import { type CarLook, DAY, DUSK, NIGHT, type RoadLook, TABLE } from "@games/road";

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

export const CARS: readonly Car[] = [
  {
    id: "wedge",
    name: "Wedge",
    at: 0,
    look: { body: "wedge", paint: "#ff8a2b", second: "#f4f1ea" },
  },
  {
    id: "taxi",
    name: "Taxi",
    at: 1_500,
    look: { body: "taxi", paint: "#f6c431", second: "#fff3c4" },
  },
  {
    ...{ id: "pickup", name: "Farm pickup", at: 4_000 },
    look: { body: "pickup", paint: "#3f8f6a", second: "#e9dcc0" },
  },
  {
    ...{ id: "oldtimer", name: "Grandpa", at: 13_000 },
    look: { body: "oldtimer", paint: "#a5302f", second: "#33202a" },
  },
  {
    ...{ id: "buggy", name: "Dune buggy", at: 20_000 },
    look: { body: "buggy", paint: "#39b7c9", second: "#ff5d8f" },
  },
  {
    ...{ id: "racer", name: "Racer", at: 42_000 },
    look: { body: "racer", paint: "#2f5fd0", second: "#ffd23c" },
  },
  {
    ...{ id: "toy", name: "Wind-up", at: 56_000 },
    look: { body: "toy", paint: "#e2574c", second: "#8fd3c8" },
  },
  {
    ...{ id: "gold", name: "Gold wedge", at: 100_000 },
    look: { body: "wedge", paint: "#ffc83d", second: "#7a4b10", shines: true },
  },
];
export const STREETS: readonly Street[] = [
  { id: "dusk", name: "Dusk street", at: 0, look: DUSK },
  { id: "night", name: "Night motorway", at: 8_000, look: NIGHT },
  { id: "day", name: "Hill road", at: 30_000, look: DAY },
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
