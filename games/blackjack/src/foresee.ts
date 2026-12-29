/**
 * What the table will look like when the host has heard what you did. So a chip leaves your hand at once,
 * and not after a trip over the line. Pure.
 */
import { seatOf, type TableView } from "@games/cards";
import type { View } from "./game";

/** `much`: the chips that lie in front of you now. Null: there is nothing on its way. */
export function foresee(view: View, seat: number, much: number | null): View {
  const own = seatOf(view.table, seat);
  if (much === null || !own || view.stage !== "play" || view.table.phase === "turn") return view;
  // After a round the first chip takes the cards away.
  const table: TableView =
    view.table.phase === "bet"
      ? structuredClone(view.table)
      : {
          ...{ ...view.table, phase: "bet", dealer: [] },
          seats: view.table.seats.map((s) => ({ ...s, bet: 0, ready: false, hands: [] })),
        };
  const mine = seatOf(table, seat);
  if (!mine) return view;
  const purses = [...view.purses];
  purses[seat] = (purses[seat] ?? 0) + mine.bet - much;
  mine.bet = much;
  mine.ready = false;
  return { ...view, table, purses };
}
