/**
 * What the owner's device keeps for a feature besides the town, one class for each. **Written by hand.** Nothing adds itself when its file
 * loads. `LiveCity` in `city.ts` makes each of them once and has it in a field with the same name, so who needs one asks the city:
 * `city.aims`. A feature has its own in `host.ts` of its folder.
 *
 * **Most features do not belong here, but in `SYSTEM_CLASSES` of `play/systems.ts`.** A system gets the town, a page has one too, and after a
 * night there is another one. Something stands in here only when both of these are so:
 *
 * - It needs the live city itself, such as its houses or who is in it, and not only the town.
 * - It goes on after a night, when there is another town.
 *
 * No page has any of this, and no save: after a load it begins again with nothing.
 */
import { Aims } from "./aims";
import type { LiveCity } from "./city";

export const CITY_PARTS = {
  aims: Aims,
} satisfies Readonly<Record<string, new (city: LiveCity) => object>>;
