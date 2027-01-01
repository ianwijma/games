/**
 * What happens to the cars of the team (rows 104, 130 and 400): a deal, the evening and the morning, a wreck, where somebody left one, and
 * a save. What is for sale, what there is to do at a place, and what that costs: `play/garage.ts`. Only the rules: no screen, and no town.
 */
import type { Rgb } from "../../drive/vehicles";
import {
  costOf,
  type Deal,
  dealsAt,
  type Garage,
  isPart,
  noGarage,
  type Owned,
  PLACES,
  STANDS,
  STOCK,
  type Stands,
  type Stock,
  stockOf,
  tuneOf,
} from "../../play/garage";
import { PARTS, type Part, PLAIN, STEPS, type Tune } from "../../play/tuning";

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

/** From a save. Older ones know nothing of it: then the car has neither. */
export function readTune(raw: unknown): Tune {
  if (raw === undefined) return PLAIN;
  if (typeof raw !== "object" || raw === null) throw new Error("no parts");
  const own = { ...PLAIN } as Record<Part, number>;
  for (const part of PARTS) {
    const step = (raw as Record<string, unknown>)[part] ?? 0;
    if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > STEPS) {
      throw new Error("no such step");
    }
    own[part] = step as number;
  }
  return own;
}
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
