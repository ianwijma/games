/**
 * Every vehicle: how big it is, how it drives, which colours it has and where it belongs. What it looks
 * like is in `draw/vehicles/`, under the same name. The numbers come from research 28 and 29.
 *
 * The lists are in `vehicles/`, and how each drives in `vehicles/drives.ts`. Here they are joined, in an order that nobody may change.
 */
import type { ZoneName } from "../map/settings";
import { BIKE_TO_TANK } from "./vehicles/biketotank";
import { FERRIES, FLOATS, RACERS, SHIPS, YACHTS } from "./vehicles/boats";
import { CARS } from "./vehicles/cars";
import {
  FAMILIES,
  type Family,
  make,
  type Rgb,
  TRAILERS,
  type TrailerName,
  type Vehicle,
} from "./vehicles/kind";
import { WORKING } from "./vehicles/working";

export { HITCH, type Rgb, TRAILERS, type TrailerName, type Vehicle } from "./vehicles/kind";

/** What stands where a map wants a truck. */
export const TRUCKS = [
  "cratewell",
  "flatbed",
  "cratewell",
  "goliard",
  "earthmaw",
  "packhorse",
] as const;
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
