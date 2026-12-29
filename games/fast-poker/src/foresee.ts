/**
 * What the table will look like when the host has heard what you did. So your cup goes down at once, and
 * not after a trip over the line. Pure.
 */
import { type PokerChoice, pokerSeat } from "@games/cards/poker";
import { turnOf, type View } from "./game";

/** What you tapped, and which choice that was the answer to. */
export interface Tapped {
  choice: PokerChoice;
  turn: number;
}

export function foresee(view: View, seat: number, tapped: Tapped | null): View {
  const own = pokerSeat(view.table, seat);
  if (!tapped || !own?.asked || own.choice !== null || tapped.turn !== turnOf(view.table)) {
    return view;
  }
  const seats = view.table.seats.map((s) =>
    s.seat === seat ? { ...s, choice: tapped.choice, chose: true } : s,
  );
  return { ...view, table: { ...view.table, seats } };
}
