/**
 * Every vehicle: how big it is, how it drives, which colours it has and where it belongs. What it looks
 * like is in `draw/vehicles/`, under the same name. The numbers come from research 28 and 29.
 */
import type { ZoneName } from "../map/settings";

/** How something drives. Metres, seconds and kilos. */
export interface Drive {
  mass: number;
  /** Metres between the axles, and which part of that lies before the centre of mass. */
  axles: number;
  front: number;
  /** The circle it turns in, between walls. */
  circle: number;
  top: number;
  /** Metres per second faster, every second: the most the front and the rear tyres can do. */
  gripFront: number;
  gripRear: number;
  /** What is left of the rear grip with the handbrake on. */
  hand: number;
  pull: number;
  brake: number;
  /** Seconds the tyres need to grab. More feels heavier. */
  bite: number;
  /** How fast the wheels turn, in radians per second. */
  steer: number;
  /** How much the gas takes from the rear grip. */
  loose: number;
}

const drive = (
  mass: number,
  axles: number,
  front: number,
  circle: number,
  top: number,
  gripFront: number,
  gripRear: number,
  hand: number,
  pull: number,
  brake: number,
  bite: number,
  steer: number,
  loose: number,
): Drive => ({
  mass,
  axles,
  front,
  circle,
  top,
  gripFront,
  gripRear,
  hand,
  pull,
  brake,
  bite,
  steer,
  loose,
});

const floats = (mass: number, top: number): Drive =>
  drive(mass, 3.4, 0.45, 12, top, 1.7, 1.7, 1, 5, 4, 0.3, 1, 0);

/** Every way of driving there is. A vehicle takes the one that fits it best. */
export const DRIVES = {
  small: drive(1100, 2.5, 0.42, 10, 26, 22, 23, 0.3, 10, 20, 0.05, 7, 0),
  sedan: drive(1450, 2.8, 0.46, 11, 30, 20, 21, 0.28, 10, 19, 0.07, 6, 0.15),
  taxi: drive(1600, 2.9, 0.47, 10.5, 29, 19, 19.5, 0.25, 9.5, 18, 0.09, 6, 0.15),
  sports: drive(1350, 2.55, 0.52, 11, 38, 27, 28, 0.28, 15, 24, 0.035, 8, 0.3),
  super: drive(1300, 2.6, 0.55, 11, 46, 30, 32, 0.28, 20, 28, 0.03, 8.5, 0.25),
  muscle: drive(1700, 2.9, 0.48, 12, 36, 21, 19, 0.2, 15, 17, 0.08, 5.5, 0.6),
  heavy: drive(2000, 3.2, 0.48, 12.5, 30, 17, 18, 0.28, 9, 17, 0.12, 5, 0.15),
  offroad: drive(2300, 2.9, 0.49, 12, 29, 16, 17.5, 0.28, 9, 17, 0.12, 5, 0.1),
  pickup: drive(2100, 3.4, 0.46, 13, 28, 16.5, 15, 0.22, 9, 16, 0.12, 5, 0.4),
  van: drive(2400, 3.5, 0.47, 13, 25, 14, 15.5, 0.28, 6.5, 14, 0.14, 4.5, 0),
  truck: drive(6500, 4.2, 0.52, 16.5, 22, 11, 12.5, 0.4, 4.5, 11, 0.18, 3.2, 0),
  lorry: drive(8000, 3.7, 0.35, 14.5, 23, 10, 11.5, 0.5, 3.5, 9, 0.2, 2.8, 0),
  /** The same with a trailer behind it. */
  towing: drive(26000, 3.7, 0.35, 22, 20, 10, 11.5, 1, 2.3, 6, 0.2, 2.8, 0),
  bus: drive(12000, 5.9, 0.58, 21.5, 21, 9.5, 11, 0.5, 3.5, 9, 0.22, 2.6, 0),
  tractor: drive(4500, 2.6, 0.6, 10, 12, 10, 11, 0.6, 4, 10, 0.1, 3, 0),
  /** On tracks: slow, heavy, and it turns nearly on the spot. */
  tracks: drive(21000, 2.6, 0.5, 5, 6.5, 10, 11, 0.6, 3.4, 9, 0.2, 2.6, 0),
  /** Eight wheels under a lot of steel. */
  armour: drive(14000, 4.4, 0.5, 16, 24, 13, 14.5, 0.35, 5.5, 13, 0.18, 3.4, 0),
  /** Slower than anything that comes after it, heavier than all of that, and on tracks it turns in its own length. */
  tank: drive(42000, 3.6, 0.5, 7, 15, 12, 13, 0.6, 4.8, 11, 0.16, 3, 0),
  /** A tram beside its rails: it only slides. */
  derailed: drive(15000, 6, 0.5, 40, 1, 9, 10, 0.6, 0.1, 6, 0.3, 1, 0),
  police: drive(1750, 2.95, 0.48, 11, 36, 24, 25, 0.27, 13.5, 22, 0.05, 7, 0.2),
  ambulance: drive(3500, 3.7, 0.5, 13.5, 28, 14.5, 16, 0.32, 7, 14, 0.13, 4.5, 0),
  fire: drive(13000, 4.6, 0.52, 18.5, 24, 11, 12.5, 0.45, 4.3, 10, 0.19, 2.8, 0),
  bike: drive(230, 1.45, 0.5, 6.5, 38, 24, 25, 0.55, 17, 18, 0.03, 9, 0.15),
  scooter: drive(150, 1.35, 0.5, 5.5, 20, 18, 19, 0.6, 7, 13, 0.04, 8, 0),
  /** A golf cart: faster than a real one, or nobody would take it, and it turns nearly on the spot. */
  cart: drive(420, 1.65, 0.48, 5.4, 11, 13, 13.5, 0.5, 5.5, 11, 0.05, 7, 0),
  /** On water: how heavy, and how fast. The rest of how a boat goes is in `boat.ts`. */
  dinghy: floats(420, 13),
  motorboat: floats(1800, 23),
  cruiser: floats(5200, 17),
  patrolboat: floats(2600, 24),
  yacht: floats(5200, 6.5),
  tug: floats(42000, 8),
  trawler: floats(60000, 8.5),
  ferry: floats(420000, 10),
  barge: floats(900000, 6),
  /** Boats that race (row 470): a bit slower than the real ones, or nobody can steer them between the piers. */
  tunnel: floats(620, 37),
  gofast: floats(4400, 31),
  sprint: floats(600, 29),
  jetski: floats(390, 26),
  motoryacht: floats(28000, 14),
  superyacht: floats(780000, 11),
  /** Two hulls and a lot of engine, so it is as fast as the old speedboats (row 494). */
  fastferry: floats(620000, 25),
  /**
   * A hundred metres long: it answers after seconds, and needs half a minute to stop. For `paddle` in `play/afloat.ts`. There
   * `steer` is how far it turns in a second, `bite` how many seconds that takes, and `gripRear` which part of going sideways
   * the water takes off every second. The axles do nothing.
   */
  boxship: drive(5200000, 60, 0.5, 200, 7.5, 0.5, 0.5, 1, 0.42, 0.3, 2.6, 0.075, 0),
} satisfies Record<string, Drive>;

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
type ColourName = keyof typeof C;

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

const make = (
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

const TOWN: ZoneName[] = ["downtown", "waterfront", "leisure-coast", "poor-side", "parks"];
const LAND: ZoneName[] = ["industry", "countryside", "waterfront"];

const RICH: ZoneName[] = [
  ...(["downtown", "rich-side", "leisure-coast", "waterfront", "airport"] as const),
  "ultra-rich",
];

/** What stands where a map wants a truck. */
export const TRUCKS = [
  "cratewell",
  "flatbed",
  "cratewell",
  "goliard",
  "earthmaw",
  "packhorse",
] as const;

/** Cars, from a city car to a hot rod: the first stretch of `VEHICLES`. **Never sort or split it:** the place of each is its number. */
const CARS: Vehicle[] = [
  make(
    "pipkin",
    "Pipkin",
    "small",
    [3.6, 1.65, 1.5],
    "small",
    { cream: 25, red: 20, mint: 20, grey: 20, yellow: 15 },
    4,
    "low",
  ),
  make(
    "nubbin",
    "Nubbin",
    "small",
    [2.9, 1.4, 1.4],
    "small",
    { orange: 35, sky: 35, cream: 30 },
    0.6,
    "mid",
    { only: TOWN },
  ),
  make(
    "tamsin",
    "Tamsin",
    "small",
    [4.3, 1.8, 1.45],
    "small",
    { grey: 30, white: 20, blue: 20, red: 15, black: 15 },
    4,
    "low",
  ),
  make(
    "merrow",
    "Merrow",
    "family",
    [4.7, 1.85, 1.45],
    "sedan",
    { silver: 25, black: 20, white: 18, blue: 17, brown: 10, wine: 10 },
    5,
    "low",
  ),
  make(
    "merrow-long",
    "Merrow Long",
    "family",
    [4.8, 1.85, 1.5],
    "sedan",
    { grey: 35, blue: 25, green: 20, brown: 20 },
    2.5,
    "low",
  ),
  make(
    "oxbow",
    "Oxbow",
    "family",
    [4.8, 1.95, 1.75],
    "offroad",
    { black: 30, white: 25, silver: 20, green: 25 },
    2.5,
    "mid",
  ),
  make("cab", "Merrow Cab", "taxi", [4.7, 1.85, 1.6], "taxi", { amber: 1 }, 1, "low"),
  make(
    "skarn",
    "Skarn",
    "sporty",
    [4.4, 1.85, 1.3],
    "sports",
    { red: 30, blue: 25, black: 25, white: 20 },
    3,
    "mid",
  ),
  make(
    "zephrel",
    "Zephrel",
    "sporty",
    [4.5, 2, 1.15],
    "sports",
    { yellow: 25, red: 25, orange: 20, white: 15, violet: 15 },
    1,
    "high",
  ),
  // The ones people turn their heads for. Mostly where the money lives.
  make(
    "rossante",
    "Fierro Rossante",
    "sporty",
    [4.6, 2, 1.15],
    "super",
    { red: 70, yellow: 20, black: 10 },
    1.2,
    "high",
    { only: RICH },
  ),
  make(
    "furioso",
    "Bullario Furioso",
    "sporty",
    [4.75, 2.08, 1.1],
    "super",
    { yellow: 35, orange: 30, green: 20, white: 15 },
    1.2,
    "high",
    { only: RICH },
  ),
  make(
    "fulmine",
    "Fulmine Nove",
    "luxury",
    [4.7, 2.05, 1.05],
    "super",
    { silver: 40, blue: 30, black: 30 },
    1.6,
    "high",
    { only: RICH },
  ),
  make(
    "vantaggio",
    "Ventarello Spyder",
    "luxury",
    [4.6, 2, 1.05],
    "super",
    { teal: 30, red: 30, white: 25, violet: 15 },
    1.4,
    "high",
    { only: RICH },
  ),
  make(
    "thrumm",
    "Thrumm",
    "sporty",
    [4.9, 1.95, 1.35],
    "muscle",
    { red: 30, black: 25, orange: 25, green: 20 },
    2,
    "mid",
  ),
  make(
    "aldermere",
    "Aldermere",
    "luxury",
    [5.3, 1.95, 1.5],
    "heavy",
    { black: 60, navy: 20, silver: 20 },
    4,
    "high",
  ),
  make(
    "stretch",
    "Aldermere Stretch",
    "luxury",
    [8.5, 1.95, 1.5],
    "van",
    { black: 70, white: 30 },
    0.5,
    "high",
    { only: ["downtown", "leisure-coast", "airport", "ultra-rich"] },
  ),
  make(
    "halcyne",
    "Halcyne",
    "luxury",
    [4.6, 1.85, 1.25],
    "sports",
    { cream: 30, red: 30, teal: 20, silver: 20 },
    2,
    "high",
  ),
  make(
    "marquessa",
    "Marquessa",
    "classic",
    [5.6, 2, 1.5],
    "heavy",
    { teal: 30, cream: 25, black: 25, pink: 20 },
    3,
    "high",
  ),
  make(
    "tinrod",
    "Tinrod",
    "classic",
    [3.9, 1.7, 1.4],
    "muscle",
    { black: 40, red: 40, violet: 20 },
    1,
    "high",
  ),
];
/**
 * Vans, lorries, whoever has a siren, and the machines of the city, the harbour, the airport and the farm: the second stretch of
 * `VEHICLES`. **Never sort or split it:** the place of each is its number.
 */
const WORKING: Vehicle[] = [
  make(
    "tinker",
    "Tinker",
    "van",
    [4.5, 1.85, 1.85],
    "van",
    { white: 50, blue: 20, red: 15, yellow: 15 },
    3,
    "low",
  ),
  make(
    "packhorse",
    "Packhorse",
    "van",
    [6, 2.05, 2.55],
    "van",
    { white: 60, grey: 15, blue: 15, red: 10 },
    4,
    "low",
  ),
  make(
    "breadbox",
    "Breadbox",
    "van",
    [7, 2.3, 3],
    "truck",
    { brown: 40, cream: 40, teal: 20 },
    1.5,
    "mid",
    { only: ["downtown", "suburbs", "rich-side", "waterfront", "ultra-rich"] },
  ),
  make(
    "mulligan",
    "Mulligan",
    "pickup",
    [5.4, 1.95, 1.85],
    "pickup",
    { white: 25, black: 25, red: 20, blue: 15, green: 15 },
    4,
    "mid",
  ),
  make(
    "mudlark",
    "Mudlark",
    "pickup",
    [5.2, 1.9, 1.8],
    "pickup",
    { rust: 40, sky: 30, green: 30 },
    2,
    "low",
    { only: ["countryside", "poor-side", "industry"] },
  ),
  make(
    "hookjaw",
    "Hookjaw",
    "pickup",
    [7.2, 2.3, 2.6],
    "truck",
    { yellow: 50, white: 30, red: 20 },
    0.4,
    "mid",
    { only: ["industry", "poor-side", "waterfront"] },
  ),
  make(
    "cratewell",
    "Cratewell",
    "truck",
    [7.2, 2.3, 3.6],
    "truck",
    { white: 50, blue: 20, green: 15, red: 15 },
    4,
    "mid",
  ),
  make(
    "flatbed",
    "Cratewell Flat",
    "truck",
    [7.5, 2.3, 2.6],
    "truck",
    { blue: 35, green: 35, red: 30 },
    2,
    "mid",
    { only: LAND },
  ),
  make(
    "goliard",
    "Goliard",
    "lorry",
    [6, 2.5, 3.8],
    "lorry",
    { white: 25, red: 25, blue: 25, green: 15, black: 10 },
    1,
    "high",
    { trailers: ["box", "container", "tank", "cars", "low", "logs", "livestock"] },
  ),
  make(
    "farhaven",
    "Farhaven",
    "coach",
    [13, 2.55, 3.7],
    "bus",
    { silver: 40, blue: 30, violet: 30 },
    1,
    "mid",
  ),
  make("patrol", "Patrol car", "emergency", [4.8, 1.85, 1.5], "police", { white: 1 }, 5, "low"),
  make(
    "patrol-van",
    "FBI armoured van",
    "emergency",
    [6.4, 2.3, 2.8],
    "truck",
    { black: 1 },
    0,
    "mid",
  ),
  make(
    "patrol-riot",
    "FBI riot truck",
    "emergency",
    [8, 2.5, 3.4],
    "fire",
    { black: 1 },
    0,
    "high",
  ),
  make("ambulance", "Ambulance", "emergency", [6.6, 2.4, 2.8], "ambulance", { white: 1 }, 2, "mid"),
  make("fire-engine", "Fire engine", "emergency", [8.7, 2.5, 3.4], "fire", { red: 1 }, 1, "mid"),
  make(
    "gulper",
    "Gulper",
    "service",
    [9.5, 2.5, 3.6],
    "fire",
    { green: 60, orange: 40 },
    3,
    "mid",
    { only: ["suburbs", "downtown", "poor-side", "rich-side", "waterfront", "parks"] },
  ),
  make(
    "whiskers",
    "Whiskers",
    "service",
    [4.3, 1.65, 2.2],
    "tractor",
    { orange: 50, white: 50 },
    1.5,
    "low",
    { only: ["downtown", "waterfront", "leisure-coast", "parks"] },
  ),
  make("roadcrew", "Roadcrew", "service", [7, 2.3, 2.8], "truck", { orange: 1 }, 1, "low"),
  make("vaultline", "Vaultline", "service", [6.2, 2.2, 2.7], "truck", { silver: 1 }, 0.8, "mid", {
    only: ["downtown", "waterfront", "rich-side", "ultra-rich"],
  }),
  // A car transporter that forgot to fold up its ramp. You drive up from behind and fly over the cab.
  make(
    "ramptruck",
    "Leapfrog",
    "truck",
    [16.5, 3, 3.3],
    "lorry",
    { red: 40, blue: 35, amber: 25 },
    1,
    "mid",
  ),
  make(
    "earthmaw",
    "Earthmaw",
    "service",
    [9.2, 2.5, 3.4],
    "fire",
    { yellow: 40, orange: 30, white: 30 },
    3,
    "mid",
    { only: ["industry", "countryside"] },
  ),
  make(
    "slurry-sue",
    "Slurry Sue",
    "service",
    [10, 2.5, 3.9],
    "fire",
    { white: 40, red: 20, blue: 20, green: 20 },
    2.5,
    "mid",
    { only: ["industry"] },
  ),
  make("longreach", "Longreach", "service", [11.8, 2.75, 3.7], "bus", { yellow: 1 }, 0.6, "high", {
    only: ["industry"],
  }),
  make(
    "scrabbler",
    "Scrabbler",
    "service",
    [5.8, 2.25, 3.4],
    "tractor",
    { yellow: 1 },
    0.6,
    "mid",
    { only: ["industry", "countryside"] },
  ),
  make(
    "quayhopper",
    "Quayhopper",
    "service",
    [5.6, 2.5, 3.2],
    "lorry",
    { white: 60, yellow: 40 },
    0,
    "low",
  ),
  make(
    "boxgrabber",
    "Boxgrabber",
    "service",
    [11.5, 4.15, 4],
    "bus",
    { red: 50, orange: 50 },
    0,
    "high",
  ),
  make(
    "prongs",
    "Prongs",
    "service",
    [3.8, 1.25, 2.2],
    "tractor",
    { orange: 60, green: 40 },
    0,
    "low",
  ),
  make(
    "snaketrain",
    "Snaketrain",
    "service",
    [3.2, 1.45, 1.5],
    "tractor",
    { yellow: 60, white: 40 },
    0,
    "low",
  ),
  make("wingfeeder", "Wingfeeder", "service", [8.4, 2.5, 3.3], "truck", { red: 1 }, 0, "mid"),
  make(
    "clodhopper",
    "Clodhopper",
    "farm",
    [4.75, 2.5, 3],
    "tractor",
    { green: 35, red: 30, blue: 20, orange: 15 },
    4,
    "mid",
  ),
  make(
    "chaffinch",
    "Chaffinch",
    "farm",
    [8.6, 3.7, 3.9],
    "tractor",
    { green: 40, yellow: 30, red: 30 },
    0,
    "high",
  ),
];
/**
 * Two bikes, an ice cream van, buses, a digger, a fuel truck, a tram, the FBI and the army: the last stretch of `VEHICLES`. **Never sort or
 * split it:** the place of each is its number.
 */
const BIKE_TO_TANK: Vehicle[] = [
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
/**
 * What is on the road. **Nobody can add one here:** it is the first group of `FLEET`, so every vehicle of the groups behind it would get
 * another number, on the network and in every save. And `trafficIn` picks the cars that drive around by themselves only out of this group.
 * So a new one behind the last group can be driven, parked and sent, but it does not come by in the traffic. Whoever wants that has to let
 * `trafficIn` look further first, and that changes which cars drive in every city.
 */
export const VEHICLES: Vehicle[] = [...CARS, ...WORKING, ...BIKE_TO_TANK];
/** One car of a tram, once it is loose. */
export const TRAMCAR = "tramcar";
/** What carries fuel without a trailer. */
export const TANKERS: ReadonlySet<string> = new Set(["slosher", "wingfeeder"]);

/** Containers. They are no vehicles, but a crane can lift them, and they have weight when they fall. */
const boxes = { red: 1, blue: 1, green: 1, orange: 1, wine: 1, grey: 1 };
export const CARGO: Vehicle[] = [1, 2, 3].map((n) =>
  make(
    `steelbox${n}`,
    "Container",
    "service",
    [12.2, 2.45, 2.6 * n],
    n === 1 ? "truck" : "lorry",
    boxes,
    0,
    "low",
  ),
);
/** The colours of containers, and which one the box on some level of a pile has. */
export const BOX_PAINT: Rgb[] = [
  [172, 70, 52],
  [54, 100, 148],
  [72, 122, 92],
  [196, 142, 58],
  [128, 124, 136],
  [122, 66, 104],
];
export const paintOf = (dice: number, level: number): number =>
  Math.floor(((dice * 997 * level) % 1) * BOX_PAINT.length);
export const boxPaint = (dice: number, level: number): Rgb =>
  BOX_PAINT[paintOf(dice, level)] as Rgb;
/** What a lorry with a container pulls, by its dice: one as long as those on a pile or two short ones, and in which colour. */
export const loadOf = (dice: number): { whole: boolean; paint: number } => ({
  whole: (dice * 7) % 1 >= 0.4,
  paint: Math.min(BOX_PAINT.length - 1, Math.floor(dice * BOX_PAINT.length)),
});
/** From this dice on there is nothing on a low loader. Below it a digger stands on it. */
export const EMPTY = 0.7;
/** And the dice for a long one in this colour. In steps that fit in one byte, so every page has exactly the same. */
export function diceForLoad(paint: number): number {
  for (let n = 0; n < 255; n++) {
    const own = loadOf(n / 255);
    if (own.whole && own.paint === paint) return n / 255;
  }
  return 0.5;
}
const CARGO_NAMES = new Set(CARGO.map((v) => v.name));
export const isCargo = (v: Vehicle): boolean => CARGO_NAMES.has(v.name);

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
/** And what never lies at a pier: a ship full of containers, see `play/vessel.ts`, and a boat of the police, see `play/cutters.ts`. */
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
/** They stand at a club house of a golf course, and nowhere else (row 502). */
export const CARTS: Vehicle[] = [
  make(
    "fairway-robbery",
    "Fairway Robbery",
    "odd",
    [2.6, 1.3, 1.9],
    "cart",
    { white: 60, cream: 25, teal: 15 },
    0,
    "low",
  ),
];
/** What stands on the drive of a mansion or before a casino: only the best there is. The same one every time for the same dice. */
export const DEAR = [
  ...["aldermere", "rossante", "fulmine", "vantaggio", "halcyne", "furioso", "marquessa"],
  ...["aldermere", "zephrel", "stretch"],
] as const;
/** On this one you sit as on a motorbike, so you fall off it as easily. */
export const isSki = ({ drive: how }: Pick<Vehicle, "drive">): boolean => how === "jetski";
/** What somebody has in their hands who takes one that sails its round. The big one with containers is there already. */
export const ON_ROUND: Readonly<Record<string, string>> = {
  ...{ speedboat: "splashback", sailboat: "knot-guilty", tug: "pushover" },
  ...{ trawler: "reel-deal", ferry: "ferrywell", barge: "dead-weight" },
};
export const isBoat = ({ vehicle }: { vehicle: Vehicle }): boolean => vehicle.family === "boat";
/** Which one lies at a pier. */
export const mooredBy = (roll: number): string =>
  (pick(FLOATS, (v) => v.often, roll) ?? (FLOATS[0] as Vehicle)).name;

/** How many players fit in it, with the one who drives. A tractor or a digger has one seat. */
export function seatsIn(v: Vehicle): number {
  if (isCargo(v) || v.name === TRAMCAR) return 0;
  if (v.family === "bike") return 2;
  if (v.name === "bobber") return 3;
  if (["aquaholic", "ferrywell", "liquid-asset", "tax-haven"].includes(v.name)) return 6;
  // One at the wheel. The others walk about on deck, or sit in their car.
  if (v.drive === "fastferry") return 1;
  if (v.drive === "tunnel") return 1;
  if (v.drive === "sprint" || isSki(v)) return 2;
  // One at the wheel. The others walk about on deck.
  if (v.drive === "boxship") return 1;
  return v.drive === "tractor" || v.drive === "tracks" || v.name === "boxgrabber" ? 1 : 4;
}

/**
 * Everything there is. Both sides of a room count in it, so new ones go at the end: in a group of their own behind the last one, or at the
 * end of that one. Never in a group that another one stands behind. See `VEHICLES` for what such a new one cannot do.
 */
export const FLEET: readonly Vehicle[] = [
  ...VEHICLES,
  ...[...CARGO, ...FLOATS, ...SHIPS, ...RACERS, ...YACHTS, ...FERRIES, ...CARTS],
];
const BY_NAME = new Map(FLEET.map((v) => [v.name, v]));
export function vehicleOf(name: string): Vehicle {
  const v = BY_NAME.get(name);
  if (!v) throw new Error(`No vehicle called ${name}`);
  return v;
}

/**
 * What drives in each zone, in percent and in the order of `FAMILIES`. "highway" goes for every highway,
 * whatever lies beside it: a lorry may pass downtown there.
 */
const MIX: Record<ZoneName | "highway", number[]> = {
  // Downtown there is more police than anywhere (L4), so also more that has a siren: see `ON_PATROL`.
  downtown: [16, 28, 14, 5, 6, 1, 14, 2, 3, 0, 7, 1, 2, 1, 0, 4],
  waterfront: [15, 30, 6, 5, 4, 2, 14, 5, 6, 2, 6, 2, 2, 1, 0, 1],
  "rich-side": [12, 34, 4, 12, 16, 5, 8, 2, 1, 0, 4, 0, 2, 0, 0, 1],
  "poor-side": [24, 30, 3, 3, 0, 6, 14, 8, 3, 0, 7, 0, 2, 0, 0, 2],
  suburbs: [18, 48, 1, 4, 3, 2, 11, 6, 2, 0, 3, 0, 1, 1, 0, 1],
  industry: [6, 14, 0, 1, 0, 1, 22, 10, 16, 20, 2, 0, 8, 0, 0, 1],
  "leisure-coast": [18, 26, 6, 10, 6, 6, 8, 4, 2, 0, 8, 3, 1, 2, 0, 1],
  countryside: [8, 26, 0, 2, 1, 3, 10, 22, 7, 8, 3, 1, 1, 0, 8, 1],
  parks: [18, 38, 4, 4, 4, 3, 10, 5, 1, 0, 8, 1, 2, 2, 0, 1],
  airport: [10, 28, 20, 2, 8, 0, 14, 3, 5, 3, 1, 5, 1, 0, 0, 1],
  // More than half is dear, and the rest works there: vans, a pickup with a mower, somebody of the staff in something small.
  "ultra-rich": [2, 10, 3, 19, 36, 10, 10, 4, 1, 0, 1, 0, 2, 0, 0, 2],
  highway: [10, 40, 2, 5, 4, 1, 15, 5, 5, 10, 2, 1, 0, 0, 0, 1],
};

/** One out of a list by its weight. `roll` is 0 to 1. */
export function pick<T>(list: readonly T[], weight: (t: T) => number, roll: number): T | undefined {
  let left = roll * list.reduce((sum, t) => sum + weight(t), 0);
  for (const t of list) {
    const own = weight(t);
    if (own <= 0) continue;
    left -= own;
    if (left <= 0) return t;
  }
  return undefined;
}

/** How each family changes over the day: morning, day, evening, night. */
const HOURS: Partial<Record<Family, [number, number, number, number]>> = {
  taxi: [0.8, 0.8, 1.3, 2],
  sporty: [0.7, 0.8, 1.4, 1.6],
  van: [1.4, 1.2, 0.7, 0.4],
  truck: [1.5, 1.2, 0.6, 0.8],
  lorry: [1.2, 1, 0.8, 1.6],
  service: [1.6, 1, 0.4, 0.8],
  farm: [1.2, 1.3, 0.6, 0.1],
  coach: [1, 1.3, 0.8, 0.2],
  odd: [0.5, 1.6, 1, 0],
};
const partOf = (hour: number) =>
  hour < 5 ? 3 : hour < 10 ? 0 : hour < 17 ? 1 : hour < 21.5 ? 2 : 3;

/**
 * There are twice as many patrol cars as the mix says (decision 567), and no more ambulances: so many times as many of all that has
 * a siren, and of those a patrol car so many times as often. The second ones are for downtown.
 */
const [SIRENS, ON_PATROL] = [
  [1.63, 1.77],
  [2, 4],
] as const;

/** What drives here. `most`: the longest that fits on this road. Always the same for the same rolls. */
export function trafficIn(
  zone: ZoneName | "highway",
  most: number,
  hour: number,
  rolls: readonly [family: number, model: number],
): Vehicle {
  const mix = MIX[zone];
  const part = partOf(hour);
  const center = zone === "downtown" ? 1 : 0;
  const fits = (v: Vehicle) =>
    v.often > 0 &&
    (v.trailers ? 16.5 : v.long) <= most &&
    (!v.only || zone === "highway" || v.only.includes(zone))
      ? v.often * (v.name === "patrol" ? ON_PATROL[center] : 1)
      : 0;
  const family = pick(
    FAMILIES,
    (f) => {
      if (!VEHICLES.some((v) => v.family === f && fits(v) > 0)) return 0;
      const more = f === "emergency" ? SIRENS[center] : 1;
      return (mix[FAMILIES.indexOf(f)] as number) * (HOURS[f]?.[part] ?? 1) * more;
    },
    rolls[0],
  );
  const own = VEHICLES.filter((v) => v.family === family);
  return pick(own, fits, rolls[1]) ?? vehicleOf("merrow");
}

export const colourOf = (v: Vehicle, roll: number): Rgb =>
  (pick(v.colours, ([, n]) => n, roll) ?? (v.colours[0] as [Rgb, number]))[0];

/** What a lorry pulls. Fuel, logs and cattle do not belong in every zone. */
export function trailerOf(
  v: Vehicle,
  zone: ZoneName | "highway",
  roll: number,
): TrailerName | null {
  if (!v.trailers) return null;
  const often = (t: TrailerName) =>
    TRAILERS[t].often *
    (zone === "countryside"
      ? (({ livestock: 3, logs: 3, container: 0.4 } as const)[t as "logs"] ?? 1)
      : 1);
  return pick(v.trailers, often, roll) ?? "box";
}
