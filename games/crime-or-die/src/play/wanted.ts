/**
 * Cars that somebody wants today (rows 74, 135, 143 and 410): three to five models, and each pays well once for the whole team,
 * at everybody who buys cars. One of each is parked somewhere, and everybody knows about where. Any other one of that model
 * counts as well. Only the rules: where they stand is in `room/city.ts`. No screen.
 */
import { type Rgb, VEHICLES, type Vehicle, vehicleOf } from "../drive/vehicles";

export interface WantedCar {
  /** The model, as `Vehicle.name`, and the colour of the one that is parked. */
  name: string;
  colour: Rgb;
  /** For one without a scratch. */
  price: number;
  /** The middle of the circle it is parked in, in whole metres, and what that part of town is called. */
  x: number;
  y: number;
  area: string;
  sold: boolean;
}
export interface Wanted {
  /** The day this is the list of. Who roams free gets a new one when all of it is sold. */
  nr: number;
  cars: readonly WantedCar[];
}
export const NOTHING_WANTED: Wanted = { nr: 0, cars: [] };
/** Metres from the middle of that circle to its edge. */
export const AROUND = 90;
/** The fewest and the most of them on a list. */
const [FEWEST, MOST] = [3, 5] as const;

/** Vans, lorries, taxis, the police and everything odd nobody asks for. Nor for what is longer than a garage. */
const KINDS = new Set<Vehicle["family"]>([
  ...(["small", "family", "sporty", "luxury", "classic", "pickup"] as const),
]);
export const MODELS: readonly Vehicle[] = VEHICLES.filter(
  (v) => KINDS.has(v.family) && v.often > 0 && v.long < 6.4,
);
/** What they pay for one, from and to (the design, "Car theft"). */
const PAYS: Readonly<Record<Vehicle["worth"], readonly [number, number]>> = {
  low: [1500, 1900],
  mid: [2000, 2500],
  high: [2600, 3000],
};

/** What the parked one is called in the town, in `Loose.from`. And which one of the list that is, or -1. */
export const wishOf = (k: number): string => `wanted:${k}`;
export const whichOf = (from: string): number =>
  /^wanted:\d$/.test(from) ? Number(from[from.length - 1]) : -1;

/**
 * Which ones, and what they pay. At least one for every island, as far as a list goes, and not only cheap or only expensive
 * ones. `dice` gives a number from 0 to 1.
 */
export function picksOf(
  islands: number,
  dice: () => number,
): { name: string; price: number; island: number }[] {
  const many = Math.min(MOST, Math.max(FEWEST, islands));
  const left = [...MODELS];
  const take = (worth: Vehicle["worth"] | null): Vehicle | undefined => {
    const all = worth ? left.filter((v) => v.worth === worth) : left;
    const [one] = all.slice(Math.floor(dice() * all.length));
    if (one) left.splice(left.indexOf(one), 1);
    return one;
  };
  const first = ["low", "mid", "high"] as const;
  return Array.from({ length: many }, (_, k) => {
    const { name, worth } = take(first[k] ?? null) ?? (MODELS[k] as Vehicle);
    const [from, to] = PAYS[worth];
    const price = Math.round((from + dice() * (to - from)) / 50) * 50;
    return { name, price, island: k % Math.max(1, islands) };
  });
}

/** What is still wanted of this model. */
export const wishFor = ({ cars }: Wanted, name: string): WantedCar | undefined =>
  cars.find((c) => c.name === name && !c.sold);
/** What they pay for it as it is now: every dent costs something. */
export const paysFor = (car: WantedCar, damage: number): number =>
  Math.round((car.price * (100 - damage)) / 1000) * 10;
export const sellsOne = (wanted: Wanted, name: string): Wanted => {
  const k = wanted.cars.findIndex((c) => c.name === name && !c.sold);
  return { ...wanted, cars: wanted.cars.map((c, i) => (i === k ? { ...c, sold: true } : c)) };
};

/** From a save. Older ones have none, and then there is a new list. */
export function readWanted(raw: unknown): Wanted {
  if (raw === undefined) return NOTHING_WANTED;
  const { nr, cars } = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(nr) || (nr as number) < 0 || !Array.isArray(cars) || cars.length > 20) {
    throw new Error("no list");
  }
  const fine = (n: unknown): n is number => typeof n === "number" && Math.abs(n) < 100_000;
  const list = cars.map((one): WantedCar => {
    const { name, colour, price, x, y, area, sold } = (one ?? {}) as Record<string, unknown>;
    if (typeof name !== "string" || typeof area !== "string" || typeof sold !== "boolean") {
      throw new Error("no car");
    }
    if (!fine(price) || price < 0 || !fine(x) || !fine(y)) throw new Error("no such price");
    if (!Array.isArray(colour) || colour.length !== 3 || !colour.every(fine)) {
      throw new Error("no colour");
    }
    const paint = colour as unknown as Rgb;
    return { name, colour: paint, price, x, y, area: area.slice(0, 60), sold };
  });
  // One that this version does not have any more: then all of them are other ones.
  const known = list.every((c) => MODELS.some((v) => v.name === c.name));
  return known ? { nr: nr as number, cars: list } : NOTHING_WANTED;
}
/** What players call it. */
export const labelOf = (name: string): string => vehicleOf(name).label;
