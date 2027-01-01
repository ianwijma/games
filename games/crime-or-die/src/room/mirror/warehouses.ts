/** Who is in a warehouse or in a yard, on a page: what they do there goes up as a report. */
import { hashText } from "../../map/num";
import type { Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { Warehouses } from "../../play/warehouses";
import { shopId } from "../../shops/company";
import type { Unit } from "../../shops/unit";
import type { PageTown } from "../pagetown";

export class WarehousesOnPage extends Warehouses {
  declare protected readonly town: PageTown;

  /** The owner's device opens it, and says so to everybody. */
  override liftGate(_by: Guest | null, unit: Unit) {
    this.town.send(["gate", shopId(hashText(unit.key))]);
  }
  /** It is off the ground at once. How much is on the truck now the owner's device says. */
  override loadsUp(_by: Guest, k: Kerb, car: Loose): boolean {
    const { town } = this;
    if (!town.once(k.key)) return false;
    town.stands.take(k.key, k.x, k.y);
    town.send(["stock", k.key, town.refTo(car)]);
    return true;
  }
}
