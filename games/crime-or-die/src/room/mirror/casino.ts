/** In a casino, on a page: the table or the machine where they play, and who watches them. */
import type { Watched } from "../../casino/eyes";
import type { TableView } from "../../casino/table";
import type { Near } from "../wire/near";
import { Piece } from "./piece";

export class CasinoOnPage extends Piece {
  /** How it stands where they play, and the report with which they sat down: what came before that is old. */
  table: TableView | null = null;
  sat = 0;
  /** Who watches them there, and the shops that do not let them in any more. */
  eyes: Watched | null = null;
  shutFor: readonly number[] = [];
  /** The news about where they play. `ack`: the last report that the town knew then. */
  hears(table: Near["table"], ack: number) {
    if (ack >= this.sat) this.table = this.page.me?.seat ? table : null;
  }
}
