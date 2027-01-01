/**
 * What every vehicle looks like: coloured boxes with a real height, like the trams. The camera looks
 * straight down, so what you know them by is the roof: its shape, and what lies on it. Everything is
 * measured from the middle, along the way it looks.
 *
 * Each has an entry in one of the lists in `vehicles/`, under its name in `drive/vehicles.ts`. **Nobody says so when one is missing:** it
 * is drawn as a Merrow then. Boats are in `boats.ts`.
 */
import type { Vehicle } from "../drive/vehicles";
import { drawBoat, hasHull } from "./boats";
import type { Colour, Solids } from "./solids";
import { BIKES } from "./vehicles/bikes";
import { BUSES } from "./vehicles/buses";
import { CARS } from "./vehicles/cars";
import type { Draw, Dress } from "./vehicles/dress";
import { MACHINES } from "./vehicles/machines";
import { SERVICES } from "./vehicles/services";
import { TRUCKS } from "./vehicles/trucks";

const SHAPES: Record<string, Draw> = {
  ...CARS,
  ...TRUCKS,
  ...SERVICES,
  ...MACHINES,
  ...BUSES,
  ...BIKES,
};

/** One vehicle, on the spot where `s` was put, looking along its direction. */
export function drawVehicle(s: Solids, v: Vehicle, d: Dress) {
  if (v.family === "boat") {
    drawBoat(s, v, d);
    return;
  }
  const c = d.colour as Colour;
  (SHAPES[v.name] ?? (SHAPES.merrow as Draw))(s, v, d, c);
}
export const hasShape = (name: string): boolean => name in SHAPES || hasHull(name);
