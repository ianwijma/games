/** Blackjack, for who does not play it. How it is played: `blackjack.ts` one folder up. */
import { gotOf, putOf, seatOf } from "@games/cards";
import type { BlackjackView } from "../blackjack";
import type { GameDef } from "../gamedef";
import { HALF } from "../stools";
import { nothing } from "../takings";

export const BLACKJACK: GameDef<BlackjackView> = {
  label: "Blackjack",
  at: { blackjack: { stools: HALF, dealer: 0.35 } },
  hides: true,
  takings: ({ round, cards, seat }) => {
    const own = seatOf(cards, seat);
    return own ? { round, won: gotOf(own), bet: putOf(own) } : nothing(round);
  },
};
