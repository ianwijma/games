/** Looks at the game, and gives what the screen has to know of it: see `seen.ts`. */
import type { CityView } from "../draw/index";
import type { World } from "../play/world";
import { lightAt } from "../sky/day";
import type { Seen } from "./seen";

/** From this dark on the button for the lamps is there: by day they would only wonder what it is for. */
const DUSK = 0.25;
export function lampsOf({ hero, flow }: World): Seen["lamps"] {
  const { car } = hero;
  if (!car || car.damage >= 100) return null;
  if (car.dim) return "off";
  return lightAt(flow.hour).lamps > DUSK ? "on" : null;
}

export function rideOf(world: World, view: CityView): Seen["ride"] {
  const now = world.travels?.now;
  if (now?.kind !== "ride") return null;
  const stops = view.nextStops(now.id);
  return { title: now.title, next: stops[0] ? `Next: ${stops[0].name}` : "", stops };
}
