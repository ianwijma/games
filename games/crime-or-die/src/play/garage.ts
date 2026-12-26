/**
 * The garage of the safehouses (rows 104, 130 and 400): three places, the same ones in every safehouse. What the team bought
 * waits outside in the morning, and a wreck costs a fixed price before it does that again. Only the rules: no screen, and
 * no town. Where a car stands is in `room/city.ts`.
 */
import type { Rgb } from "../drive/vehicles";
import type { Goods } from "../shops/kinds";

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
  { name: "thrumm", label: "Thrumm", price: 9000, says: "A muscle car. Loud and fast" },
  { name: "fulmine", label: "Fulmine Nove", price: 25_000, says: "The fastest there is" },
];
const stockOf = (name: string): Stock | undefined => STOCK.find((s) => s.name === name);
const labelOf = (name: string): string => stockOf(name)?.label ?? name;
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

/** What somebody can do at a place: buy one of these, take it out, or have it made whole. In this order on the line. */
export const DEALS = ["buy", "out", "mend"] as const;
export interface Deal {
  what: (typeof DEALS)[number];
  /** Which one, for who buys. */
  stock: number;
}
/** What there is to do at a place now. Nothing for a car that is out. */
export function dealsAt(garage: Garage, place: number, day: boolean): Deal[] {
  const own = garage[place];
  if (own === undefined) return [];
  if (own === null) return STOCK.map((_, stock) => ({ what: "buy", stock }));
  if (own.stands === "wreck") return [{ what: "mend", stock: 0 }];
  // At night nobody goes out. In the morning they all stand there by themselves.
  return own.stands === "in" && day ? [{ what: "out", stock: 0 }] : [];
}
export function costOf(garage: Garage, place: number, { what, stock }: Deal): number {
  if (what === "buy") return STOCK[stock]?.price ?? 0;
  const own = garage[place];
  const price = (own && stockOf(own.name)?.price) ?? 0;
  return what === "mend" ? Math.round((price * MENDS) / 10) * 10 : 0;
}

/** The same as something to buy, for the list at the place. And a car that needs nothing, only to look at. */
export function goodsAt(garage: Garage, place: number, day: boolean): Goods[] {
  const own = garage[place];
  const deals = dealsAt(garage, place, day);
  const label = own ? labelOf(own.name) : "";
  if (own && deals.length === 0) {
    const out = own.stands === "out";
    const tells = out ? "It is out in the city" : "It waits outside in the morning";
    return [{ name: label, price: 0, does: "garage", theirs: true, tells }];
  }
  return deals.map((deal): Goods => {
    const price = costOf(garage, place, deal);
    const to = STOCK[deal.stock] as Stock;
    const [name, tells] = {
      buy: [to.label, to.says],
      out: [label, "Take it out. It waits before the door"],
      mend: [`Repair the ${label}`, "A wreck. After this it is as good as new"],
    }[deal.what] as [string, string];
    return { name, price, does: "garage", tells };
  });
}

/** What is left after a deal. By day whatever is whole goes out at once. Null: that cannot be now. */
export function dealt(
  garage: Garage,
  place: number,
  deal: Deal,
  day: boolean,
  colour: Rgb,
): Garage | null {
  const can = dealsAt(garage, place, day);
  if (!can.some((d) => d.what === deal.what && d.stock === deal.stock)) return null;
  const stands: Stands = day ? "out" : "in";
  const { name } = STOCK[deal.stock] as Stock;
  return garage.map((own, k) => {
    if (k !== place) return own;
    if (deal.what === "buy" || !own) return { name, colour, stands };
    return { name: own.name, colour: own.colour, stands };
  });
}
const all = (garage: Garage, to: Stands): Garage =>
  garage.map((own) => {
    if (!own) return null;
    const { name, colour, stands } = own;
    return { name, colour, stands: stands === "wreck" ? "wreck" : to };
  });
/** In the evening everything comes in, also what somebody left at the other end of the city. In the morning it goes out. */
export const evening = (garage: Garage): Garage => all(garage, "in");
export const morning = (garage: Garage): Garage => all(garage, "out");
/** One that was out is a wreck now. */
export const lost = (garage: Garage, place: number): Garage =>
  garage.map((own, k) => {
    if (!own || k !== place || own.stands !== "out") return own;
    return { name: own.name, colour: own.colour, stands: "wreck" };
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
    const { name, colour, stands } = one as Record<string, unknown>;
    if (typeof name !== "string" || !STANDS.includes(stands as Stands)) throw new Error("no car");
    const fine = (n: unknown) => typeof n === "number" && n >= 0 && n <= 255;
    if (!Array.isArray(colour) || colour.length !== 3 || !colour.every(fine)) {
      throw new Error("no colour");
    }
    const paint = colour as unknown as Rgb;
    return stockOf(name) ? { name, colour: paint, stands: stands as Stands } : null;
  });
  return Array.from({ length: PLACES }, (_, k) => own[k] ?? null);
}
