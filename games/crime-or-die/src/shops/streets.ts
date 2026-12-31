/**
 * What real streets have besides food and clothes: three post offices, chemists, butchers, travel agents,
 * and restaurants from cheap soup to fourteen courses. Names, slogans and what they sell come from research
 * 37 and 40, where every name was looked up once. Each takes the plan of a shop we have, with things and
 * colours of its own.
 *
 * The shops are in `streets/`, a file for each sort. Which shop stands where is a roll over this list in its order: `kinds.ts`.
 * One more gives every city other shops: `kinds.test.ts` is red then.
 */
import { DAILY, POST } from "./streets/daily";
import { GOODS } from "./streets/goods";
import { QUICK } from "./streets/quick";
import { RESTAURANTS } from "./streets/restaurants";
import type { Variant } from "./variant";

export const STREETS: Variant[] = [...POST, ...DAILY, ...GOODS, ...RESTAURANTS, ...QUICK];
