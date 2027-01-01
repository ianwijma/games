/** A hold-up on a page. Nobody empties a till here: it says which one, and how much of it they had when they let go. */
import { hashText } from "../../map/num";
import type { Guest } from "../../play/guest";
import type { Happenings } from "../../room/happening";
import type { PageTown } from "../../room/pagetown";
import { shopId } from "../../shops/company";
import type { Unit } from "../../shops/unit";
import { Holdups } from "./rules";

export class HoldupsOnPage extends Holdups {
  declare protected readonly town: PageTown;

  override holdsUp(_by: Guest, floor: Unit, stall: number) {
    this.town.send(["holdup", shopId(hashText(floor.key)), stall]);
  }
  override letsTillGo(_by: Guest, part: number) {
    this.town.send(["till", Math.round(Math.min(1, part) * 100)]);
  }
}

export const HOLDUPS = {
  /** A friend began: whoever stands behind that till has their hands up here too. */
  holdup(page, e, myself) {
    if (e.by !== myself) page.me?.seesHoldup(e.shop, e.stall);
  },
} satisfies Partial<Happenings>;
