/** What a vehicle is: its family, its size and its colours, and what makes one. And the trailers. */
import type { ZoneName } from "../../map/settings";
import type { DRIVES } from "./drives";

export type Rgb = readonly [number, number, number];
const C = {
  white: [226, 222, 214],
  cream: [222, 206, 172],
  silver: [168, 170, 182],
  grey: [112, 112, 126],
  black: [44, 40, 54],
  red: [186, 50, 54],
  wine: [118, 40, 58],
  orange: [214, 116, 54],
  amber: [226, 164, 48],
  yellow: [222, 184, 72],
  mint: [124, 190, 160],
  green: [66, 116, 84],
  teal: [58, 134, 140],
  sky: [116, 164, 206],
  blue: [58, 90, 150],
  navy: [40, 52, 92],
  violet: [112, 74, 140],
  pink: [222, 134, 160],
  brown: [116, 78, 56],
  rust: [140, 78, 50],
  olive: [94, 104, 62],
} satisfies Record<string, Rgb>;
export type ColourName = keyof typeof C;

/** Families as in the zone table: a zone picks the family, the family picks the vehicle. */
export const FAMILIES = [
  "small",
  "family",
  "taxi",
  "sporty",
  "luxury",
  "classic",
  "van",
  "pickup",
  "truck",
  "lorry",
  "bike",
  "coach",
  "service",
  "odd",
  "farm",
  "emergency",
] as const;
/** A boat is in no zone, because nobody meets one on a street. */
export type Family = (typeof FAMILIES)[number] | "boat";

export interface Vehicle {
  name: string;
  /** What players see. */
  label: string;
  family: Family;
  long: number;
  wide: number;
  high: number;
  drive: keyof typeof DRIVES;
  /** With how often each comes. */
  colours: [Rgb, number][];
  /** How often it comes within its family. 0: never in normal traffic. */
  often: number;
  /** Only in these zones. */
  only?: ZoneName[];
  /** What it is worth at the chop shop. */
  worth: "low" | "mid" | "high";
  /** It pulls one of these. */
  trailers?: TrailerName[];
}

export const make = (
  name: string,
  label: string,
  family: Family,
  [long, wide, high]: [number, number, number],
  how: keyof typeof DRIVES,
  colours: Partial<Record<ColourName, number>>,
  often: number,
  worth: Vehicle["worth"],
  more: Pick<Vehicle, "only" | "trailers"> = {},
): Vehicle => ({
  name,
  label,
  family,
  long,
  wide,
  high,
  drive: how,
  colours: Object.entries(colours).map(([c, n]) => [C[c as ColourName], n]),
  often,
  worth,
  ...more,
});

export const TRAILERS = {
  box: { label: "Box trailer", long: 13.6, high: 4, often: 30 },
  container: { label: "Container", long: 12.2, high: 3.9, often: 30 },
  tank: { label: "Fuel tank", long: 11.5, high: 3.6, often: 26 },
  cars: { label: "Car carrier", long: 13.6, high: 4, often: 8 },
  low: { label: "Low loader", long: 13.5, high: 1, often: 6 },
  logs: { label: "Logs", long: 12.5, high: 3.6, often: 8 },
  livestock: { label: "Livestock", long: 12, high: 3.8, often: 10 },
} as const;
export type TrailerName = keyof typeof TRAILERS;
/** How every trailer hangs on its lorry: the hitch behind its middle, then to the trailer's middle and axle. */
export const HITCH = { behind: 2.1, middle: 4.6, axle: 7.7, wide: 2.55 } as const;
