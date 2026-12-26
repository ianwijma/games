/**
 * The garage of the safehouses (rows 104, 130 and 400): three places, the same ones in every safehouse. What the team bought
 * waits outside in the morning, and a wreck costs a fixed price before it does that again. Only the rules: no screen, and
 * no town. Where a car stands is in `room/city.ts`.
 */
import { isBoat, type Rgb, vehicleOf } from "../drive/vehicles";
import type { Goods } from "../shops/kinds";
import { TANK } from "./army";
import {
  PARTS,
  type Part,
  PLAIN,
  priceOfPart,
  readTune,
  STEPS,
  saysOfPart,
  type Tune,
} from "./tuning";

/** Places for a car. */
export const PLACES = 3;
/**
 * - in: it stands in the garage. out: it is somewhere in the city.
 * - wreck: it burned out, sank or is gone. It stands in the garage again, and does nothing until somebody pays.
 */
export const STANDS = ["in", "out", "wreck"] as const;
export type Stands = (typeof STANDS)[number];
export interface Owned {
  name: string;
  colour: Rgb;
  stands: Stands;
  /** Where somebody left it, in whole metres, when it is out. */
  at?: readonly [x: number, y: number];
  /** What was built into it. Nothing: it is as it was sold. */
  tune?: Tune;
  /** Bought this night, for so much with all that was built into it since: until the morning they can give it back (row 135). */
  paid?: number;
}
/** What the team has, by place. Null: that one is empty. */
export type Garage = readonly (Owned | null)[];
export const noGarage = (): Garage => Array.from({ length: PLACES }, () => null);

interface Stock {
  name: string;
  label: string;
  price: number;
  /** Why you would want it, in a few words. */
  says: string;
}
/** What is for sale: something for the first evening, and something to save for (row 83). */
export const STOCK: readonly Stock[] = [
  { name: "gravelgrin", label: "Gravelgrin", price: 1200, says: "A bike. Fits through any gap" },
  { name: "mulligan", label: "Mulligan", price: 2500, says: "A pickup. Hard to stop" },
  { name: "packhorse", label: "Packhorse", price: 3000, says: "A van, with room for loot" },
  { name: "splashback", label: "Splashback", price: 4000, says: "A fast boat, at a pier" },
  { name: "thrumm", label: "Thrumm", price: 9000, says: "A muscle car. Loud and fast" },
  { name: "fulmine", label: "Fulmine Nove", price: 25_000, says: "The fastest there is" },
  // The most expensive thing there is (feedback 230).
  { name: TANK, label: "Tank", price: 60_000, says: "Slow, with a cannon. Hard to stop" },
];
const stockOf = (name: string): Stock | undefined => STOCK.find((s) => s.name === name);
const labelOf = (name: string): string => stockOf(name)?.label ?? name;
/** Whether it waits on the water (row 109). */
export const floats = (name: string): boolean => isBoat({ vehicle: vehicleOf(name) });
/** Where one that is taken out waits, and where one that is home will be in the morning. */
const outOf = (name: string): string =>
  `Take it out. It waits ${floats(name) ? "at the closest pier" : "before the door"}`;
const homeOf = (name: string): string =>
  `It waits ${floats(name) ? "at the closest pier" : "outside"} in the morning`;
/** A car that somebody left in the city: for the maps, and for who wants to go to it. */
export interface LeftCar {
  place: number;
  name: string;
  x: number;
  y: number;
}
export const leftBehind = (garage: Garage): LeftCar[] =>
  garage.flatMap((own, place) => {
    const [x, y] = own?.at ?? [];
    if (!own || x === undefined || y === undefined) return [];
    return [{ place, name: `Your ${labelOf(own.name)}`, x, y }];
  });
/** This part of what it cost makes a wreck whole again. */
const MENDS = 0.2;

/** What a car of the team is called in the town, in `Loose.from`. And which place that is, or -1. */
export const badgeOf = (place: number): string => `own:${place}`;
export const placeOf = (from: string): number =>
  /^own:\d$/.test(from) && Number(from[4]) < PLACES ? Number(from[4]) : -1;

/**
 * What somebody can do at a place: buy one of these, take it out, have it made whole, have a part made better, or give back what
 * they bought this night. In this order on the line, so a new one comes last.
 */
export const DEALS = ["buy", "out", "mend", ...PARTS, "back"] as const;
export interface Deal {
  what: (typeof DEALS)[number];
  /** Which one, for who buys. For a part: which step of it, so nobody pays for one that a friend just bought. */
  stock: number;
}
const isPart = (what: Deal["what"]): what is Part => (PARTS as readonly string[]).includes(what);
/** What was built into it (rows 71 and 135). */
export const tuneOf = (own: Owned | null | undefined): Tune => own?.tune ?? PLAIN;

/** What there is to do at a place now. */
export function dealsAt(garage: Garage, place: number, day: boolean): Deal[] {
  const own = garage[place];
  if (own === undefined) return [];
  if (own === null) return STOCK.map((_, stock) => ({ what: "buy", stock }));
  // Burnt out, it has to be whole first.
  if (own.stands === "wreck") return [{ what: "mend", stock: 0 }];
  // Nothing of what they sell fits a tank or a boat.
  const fits = own.name === TANK || floats(own.name) ? [] : PARTS;
  const parts = fits.map((what): Deal => ({ what, stock: tuneOf(own)[what] + 1 }));
  // At night nobody goes out. In the morning they all stand there by themselves.
  if (day) return own.stands === "in" ? [{ what: "out", stock: 0 }, ...parts] : parts;
  return own.paid === undefined ? parts : [...parts, { what: "back", stock: 0 }];
}
/** What that costs. Less than nothing: they get so much back. */
export function costOf(garage: Garage, place: number, { what, stock }: Deal): number {
  if (what === "buy") return STOCK[stock]?.price ?? 0;
  if (isPart(what)) return priceOfPart(what, stock - 1) ?? 0;
  const own = garage[place];
  if (what === "back") return -(own?.paid ?? 0);
  const price = (own && stockOf(own.name)?.price) ?? 0;
  return what === "mend" ? Math.round((price * MENDS) / 10) * 10 : 0;
}

const PART_NAMES: Readonly<Record<Part, string>> = { nitro: "Nitro", tyres: "Tyres" };
/** The same as something to buy, for the list at the place: in the same order. And below that how a car is that is whole. */
export function goodsAt(garage: Garage, place: number, day: boolean): Goods[] {
  const own = garage[place];
  const label = own ? labelOf(own.name) : "";
  const goods = dealsAt(garage, place, day).map((deal): Goods => {
    const { what, stock } = deal;
    const price = costOf(garage, place, deal);
    if (isPart(what)) {
      const steps = stock - 1;
      const own = { name: PART_NAMES[what], price, does: what, steps } as const;
      const tells = saysOfPart(what, Math.min(STEPS, stock));
      return { ...own, tells, ...(steps >= STEPS && { theirs: true }) };
    }
    if (what === "back") {
      const tells = "All you paid for it. Only until the morning";
      return { name: "Give it back", price: 0, gives: -price, does: "garage", tells };
    }
    const to = STOCK[stock] as Stock;
    const [name, tells] = {
      buy: [to.label, to.says],
      out: [label, own ? outOf(own.name) : ""],
      mend: [`Repair the ${label}`, "A wreck. After this it is as good as new"],
    }[what] as [string, string];
    return { name, price, does: "garage", tells };
  });
  if (!own || own.stands === "wreck" || (own.stands === "in" && day)) return goods;
  const tells = own.stands === "out" ? "It is out in the city" : homeOf(own.name);
  return [...goods, { name: label, price: 0, does: "garage", theirs: true, tells }];
}

/** What is left after a deal. By day whatever is whole goes out at once. Null: that cannot be now. */
export function dealt(
  garage: Garage,
  place: number,
  deal: Deal,
  day: boolean,
  colour: Rgb,
): Garage | null {
  const { what, stock } = deal;
  const can = dealsAt(garage, place, day);
  if (!can.some((d) => d.what === what && d.stock === stock)) return null;
  if (isPart(what)) {
    if (stock > STEPS) return null;
    const much = costOf(garage, place, deal);
    // Also into one that is out: it is there at once.
    return garage.map((own, k) => {
      if (!own || k !== place) return own;
      const { paid } = own;
      const part = { ...own, tune: { ...tuneOf(own), [what]: stock } };
      return paid === undefined ? part : { ...part, paid: paid + much };
    });
  }
  const stands: Stands = day ? "out" : "in";
  const { name, price } = STOCK[stock] as Stock;
  return garage.map((own, k) => {
    if (k !== place) return own;
    if (what === "back") return null;
    if (what !== "buy" && own) return again(own, stands);
    return { name, colour, stands, ...(!day && { paid: price }) };
  });
}
/** The same car somewhere else. Where somebody left it does not count any more, and what is built into it stays (row 104). */
const again = ({ name, colour, tune }: Owned, stands: Stands): Owned => {
  return { name, colour, stands, ...(tune && { tune }) };
};
const all = (garage: Garage, to: Stands): Garage =>
  garage.map((own) => own && again(own, own.stands === "wreck" ? "wreck" : to));
/** In the evening everything comes in, also what somebody left at the other end of the city. In the morning it goes out. */
export const evening = (garage: Garage): Garage => all(garage, "in");
export const morning = (garage: Garage): Garage => all(garage, "out");
/** One that was out is a wreck now. */
export const lost = (garage: Garage, place: number): Garage =>
  garage.map((own, k) => {
    return !own || k !== place || own.stands !== "out" ? own : again(own, "wreck");
  });
/** Somebody left it there. */
export const left = (garage: Garage, place: number, x: number, y: number): Garage =>
  garage.map((own, k) =>
    own && k === place ? { ...own, at: [Math.round(x), Math.round(y)] as const } : own,
  );

/** From a save. Older ones have no garage. A car this version does not sell any more is gone. */
export function readGarage(raw: unknown): Garage {
  if (raw === undefined) return noGarage();
  if (!Array.isArray(raw) || raw.length > 20) throw new Error("no garage");
  const own = raw.slice(0, PLACES).map((one): Owned | null => {
    if (one === null) return null;
    if (typeof one !== "object") throw new Error("no car");
    // Where it stands the town says again.
    const { name, colour, stands, tune, paid } = one as Record<string, unknown>;
    if (typeof name !== "string" || !STANDS.includes(stands as Stands)) throw new Error("no car");
    const fine = (n: unknown) => typeof n === "number" && n >= 0 && n <= 255;
    if (!Array.isArray(colour) || colour.length !== 3 || !colour.every(fine)) {
      throw new Error("no colour");
    }
    const car: Owned = { name, colour: colour as unknown as Rgb, stands: stands as Stands };
    // Older ones have no parts.
    if (tune !== undefined) car.tune = readTune(tune);
    if (typeof paid === "number" && paid > 0 && paid < 1e6) car.paid = paid;
    return stockOf(name) ? car : null;
  });
  return Array.from({ length: PLACES }, (_, k) => own[k] ?? null);
}
