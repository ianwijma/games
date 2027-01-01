/**
 * In a casino, on a page: the table or the machine where they play, and who watches them. What they do there goes up as a report. The
 * owner's device throws the dice, and says what came of it.
 */
import type { Watched } from "../../casino/eyes";
import type { TableView } from "../../casino/table";
import { Casinos } from "../../play/casinos";
import type { Guest } from "../../play/guest";
import type { Unit } from "../../shops/unit";
import type { PageTown } from "../pagetown";
import type { Near } from "../wire/near";

export class CasinosOnPage extends Casinos {
  declare protected readonly town: PageTown;
  /** How it stands where they play, and the report with which they sat down: what came before that is old. */
  table: TableView | null = null;
  sat = 0;
  /** Who watches them there, and the shops that do not let them in any more. */
  sees: Watched | null = null;
  shutFor: readonly number[] = [];
  /** The news about where they play. `ack`: the last report that the town knew then. */
  hears(table: Near["table"], ack: number) {
    if (ack >= this.sat) this.table = this.town.me?.seat ? table : null;
  }

  override sit(_by: Guest, _unit: Unit, n: number, stool: number): boolean {
    this.table = null;
    this.sat = this.town.send(["sit", this.town.me?.shop ?? 0, n, stool]);
    return true;
  }
  override stand() {
    this.table = null;
    this.town.paid = this.town.send(["rise"]);
  }
  /** The owner's device draws what comes of it. Here the money goes at once. */
  override ask(_by: Guest, what: number, much: number) {
    this.town.me?.spends(much);
    this.town.paid = this.town.send(["bet", what, much]);
  }
  override throws(_by: Guest, n: number, hand: readonly number[]) {
    this.town.send(["dice", n, hand]);
  }
  override view(): TableView | null {
    return this.table;
  }
  override watched(): Watched | null {
    return this.sees;
  }
  override barred(): readonly number[] {
    return this.shutFor;
  }
  override cough() {
    this.town.send(["cough"]);
    // It takes a moment until that comes back, and nobody coughs twice.
    if (this.sees) this.sees = { ...this.sees, told: true };
  }
}
