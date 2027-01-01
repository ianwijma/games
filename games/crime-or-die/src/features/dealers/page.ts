/** Who buys stolen things, on a page: what somebody sells there is sold at once, and goes up as a report. */
import type { Loose } from "../../play/loose";
import type { Pad } from "../../play/pads";
import type { PageTown } from "../../room/pagetown";
import { Dealers } from "./rules";

export class DealersOnPage extends Dealers {
  declare protected readonly town: PageTown;

  /** What a buyer has goes on here by itself: no message says where it is. */
  follows() {
    this.trade();
  }
  override sell(car: Loose, pad: Pad): number | null {
    const price = super.sell(car, pad);
    if (price !== null) this.tells();
    return price;
  }
  override unloads(car: Loose, pad: Pad): number | null {
    const price = super.unloads(car, pad);
    if (price !== null) this.tells();
    return price;
  }
  /** One report for both: the owner's device sees what it was. News of their money from before that is old. */
  private tells() {
    const { town } = this;
    town.paid = town.send(["sell"]);
  }
}
