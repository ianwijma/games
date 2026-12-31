/**
 * Arcades, casinos and clubs, from a black room with six cabinets to a hall with a hundred slots. Every arcade has at
 * least one machine of each game, and more of what it is known for. Which of them you can play: see `casino/seats.ts`. The
 * `Goods` of an arcade are drinks and coins. Sizes, levels and names come from research 39, where every name was looked up.
 * Everybody in a club is an adult and wears clothes.
 *
 * The places are in `games/`, a file for each sort. Which shop stands where is a roll over this list in its order: `kinds.ts`.
 * One more gives every city other shops: `kinds.test.ts` is red then.
 */
import { ARCADES } from "./games/arcades";
import { CASINOS } from "./games/casinos";
import { CLUBS } from "./games/clubs";
import type { Variant } from "./variant";

export const NIGHT: Variant[] = [...ARCADES, ...CASINOS, ...CLUBS];
