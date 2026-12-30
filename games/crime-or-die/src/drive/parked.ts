/** Which car stands parked somewhere. */
import type { ZoneName } from "../map/settings";
import { colourOf, type Rgb, trafficIn, type Vehicle } from "./vehicles";

export const again = (dice: number, k: number) => (dice * 613 * k) % 1;
/** The longest car that fits in a parking place along the kerb. */
const PARKS = 5.7;

/** Which car stands in a zone. The same one every time for the same dice. */
export function parkedIn(zone: ZoneName, dice: number): { vehicle: Vehicle; colour: Rgb } {
  const vehicle = trafficIn(zone, PARKS, 12, [again(dice, 1), again(dice, 3)]);
  return { vehicle, colour: colourOf(vehicle, again(dice, 7)) };
}
