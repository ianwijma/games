/** Fast poker, for who does not play it. How it is played: `poker.ts` one folder up. */
import { pokerSeat } from "@games/cards/poker";
import type { GameDef } from "../gamedef";
import type { PokerView } from "../pokerview";
import { row, type Stool } from "../stools";
import { nothing } from "../takings";

export const POKER: GameDef<PokerView> = {
  label: "Fast poker",
  at: {
    poker: {
      stools: [
        ...row([-0.7, 0, 0.7], -0.78),
        ...[-0.7, 0.7].map((along): Stool => [along, 0.78, 0, -1]),
        ...[-1.35, 1.35].map((along): Stool => [along, 0, -Math.sign(along), 0]),
      ],
      dealer: -0.05,
    },
  },
  takings: ({ round, cards, seat }) => {
    // What nobody could answer just comes back, so that is no win.
    const own = pokerSeat(cards, seat);
    return own ? { round, won: own.got, bet: own.put } : nothing(round);
  },
};
