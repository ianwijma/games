/**
 * What the table will look like when the host has heard what you did. So a chip leaves your hand at once,
 * and not after a trip over the line. Pure.
 */
import { foreseeBet, seatOf } from "@games/cards";
import type { View } from "./game";

/** `much`: the chips that lie in front of you now. Null: there is nothing on its way. */
export function foresee(view: View, seat: number, much: number | null): View {
  const own = seatOf(view.table, seat);
  if (much === null || !own || view.stage !== "play" || view.table.phase === "turn") return view;
  const lies = view.table.phase === "bet" ? own.bet : 0;
  const purses = [...view.purses];
  purses[seat] = (purses[seat] ?? 0) + lies - much;
  return { ...view, table: foreseeBet(view.table, seat, much), purses };
}
