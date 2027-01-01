/** Bringing cash to safety, on a page: what somebody handed over goes up as a report. How much that was the owner's device knows itself. */
import { Banks } from "../../play/banks";
import type { Head } from "../head";
import type { PageTown } from "../pagetown";

export class BanksOnPage extends Banks {
  declare protected readonly town: PageTown;

  override deposit() {
    this.town.paid = this.town.send(["bank"]);
  }
}

/** The bank is open by day. Without days there is none. */
export const opensBanks = (page: PageTown, { run }: Head) => {
  page.systems.banks.open = run?.phase === "day";
};
