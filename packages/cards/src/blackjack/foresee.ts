/**
 * What a table will look like when the host has heard which chips you put down. So a chip leaves your
 * hand at once, and not after a trip over the line. Pure.
 */
import { seatOf, type TableView } from "./table";

/** `much`: the chips that lie in front of you now, in all. During a hand nothing changes. */
export function foreseeBet(view: TableView, seat: number, much: number): TableView {
  if (view.phase === "turn" || !seatOf(view, seat)) return view;
  // After a round the first chip takes the cards away.
  const table: TableView =
    view.phase === "bet"
      ? structuredClone(view)
      : {
          ...{ ...view, phase: "bet", dealer: [] },
          seats: view.seats.map((s) => ({ ...s, bet: 0, ready: false, hands: [] })),
        };
  const mine = seatOf(table, seat);
  if (mine) Object.assign(mine, { bet: much, ready: false });
  return table;
}
