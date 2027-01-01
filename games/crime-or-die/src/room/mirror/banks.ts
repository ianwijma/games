/** Bringing cash to safety, on a page: what somebody handed over goes up as a report. How much that was the owner's device knows itself. */
import { Banks } from "../../play/banks";
import type { PageTown } from "../pagetown";

export class BanksOnPage extends Banks {
  declare protected readonly town: PageTown;

  override deposit() {
    this.town.paid = this.town.send(["bank"]);
  }
}
