/** What the coins over a panel say when somebody wins: the same words as below the game. */
import type { View } from "../casino/gameview";
import { dollars } from "./casinoparts";
import type { Says } from "./panel";

/** A thing in their pocket is no money yet. */
export const YOURS = "Yours!";
/** What they won on top of their bet. */
export const gained: Says<View> = (_, { won, bet }) => `+${dollars(won - bet)}`;
/** All that came out, for a machine where a play has a price and is no bet. */
export const paid: Says<View> = (_, { won }) => `+${dollars(won)}`;
/** And a thing may fall out of this one. What they could not carry was sold, so that is money again. */
export const paidOrYours: Says<View & { got: number | null }> = (table, takings) =>
  table.got !== null && !table.sold ? YOURS : paid(table, takings);
