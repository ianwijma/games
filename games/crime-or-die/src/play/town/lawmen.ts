/**
 * The police on the road, as the town has them: a patrol car out of nowhere, and who drives over spikes. And what hides somebody from
 * above. What they think is in `police.ts`. No screen.
 */
import { colourOf, vehicleOf } from "../../drive/vehicles";
import { isTank } from "../army";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import type { Town } from "../town";
import { holdsSpikes } from "../tuning";
import { crosses } from "./spikes";

/** Metres from the trunk of a tree that its leaves hide somebody from the air. */
const CROWN = 2.4;

/** Whether something hangs over somebody, so nobody sees them from the air: a roof, a bridge or a tree. */
export function covered(town: Town, { near }: Guest, x: number, y: number, h: number): boolean {
  if (town.floors.covered(x, y, h)) return true;
  const under = (k: Kerb) => Math.hypot(k.x - x, k.y - y) < CROWN && Math.abs(k.h - h) < 2;
  return near.kerbs.some((k) => k.what === "tree" && under(k));
}

// --- What the police put on the road ---

/** A patrol car out of nowhere, where nobody looks. */
export function patrolCar(town: Town, x: number, y: number, dir: number): Loose {
  const vehicle = vehicleOf("patrol");
  return town.free(vehicle, colourOf(vehicle, 0.5), 0.5, x, y, dir);
}
/** Whoever drives over spikes has flat tyres. The police know where they lie. */
export function spikes(town: Town) {
  for (const { hero } of town.guests) {
    const { car } = hero;
    if (!car) continue;
    const from = town.rolled.get(car) ?? { x: car.x, y: car.y };
    town.rolled.set(car, { x: car.x, y: car.y });
    if (car.flat || Math.abs(car.h) > 0.5 || !town.strips.some((o) => crosses(o, from, car))) {
      continue;
    }
    if (isTank(car) || holdsSpikes(town.tuneOf(car))) continue;
    car.flat = true;
    town.show({ kind: "shatter", x: car.x, y: car.y, h: 0, vx: 0, vy: 0, made: "metal" });
  }
}
