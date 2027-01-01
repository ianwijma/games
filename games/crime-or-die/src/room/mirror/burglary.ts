/**
 * Breaking into the rooms of a hotel, on a page. It says which door somebody opened and which room they went through. What was in there, and
 * who heard it, comes back from the owner's device.
 */
import { hashText } from "../../map/num";
import { Burglaries } from "../../play/burglary";
import type { Guest } from "../../play/guest";
import { shopId } from "../../shops/company";
import type { Unit } from "../../shops/unit";
import type { Happenings } from "../happening";
import type { PageTown } from "../pagetown";

export class BurglariesOnPage extends Burglaries {
  declare protected readonly town: PageTown;

  override opens(_by: Guest, floor: Unit, number: number, kicked: boolean) {
    this.town.send(["door", shopId(hashText(floor.key)), number, kicked]);
  }
  override searches(_by: Guest, floor: Unit, number: number) {
    this.town.send(["search", shopId(hashText(floor.key)), number]);
  }
}

export const BURGLARY = {
  haul(page, e, myself) {
    if (e.to === myself) page.me?.hauled(e);
  },
} satisfies Partial<Happenings>;
