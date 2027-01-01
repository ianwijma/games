/**
 * What the owner's device keeps for a feature besides the town, one class for each. **Written by hand.** Nothing adds itself when its file
 * loads. `LiveCity` in `city.ts` makes each of them once and has it in a field with the same name, so who needs one asks the city:
 * `city.aims`. A feature has its own in `host.ts` of its folder.
 *
 * **Most features do not belong here, but in `SYSTEM_CLASSES` of `play/systems.ts`.** A system gets the `Town` and cannot reach the live city. So
 * only what needs that stands in here, such as its houses, or who held up which shop.
 *
 * It goes on after a night, when there is another town: what is about one town has to look whether it is still that one. No page has any of
 * this, and no save: after a load it begins again with nothing.
 */
import { Aims } from "../features/hitlist/host";
import type { LiveCity } from "./city";

export const CITY_PARTS = {
  aims: Aims,
} satisfies Readonly<Record<string, new (city: LiveCity) => object>>;
