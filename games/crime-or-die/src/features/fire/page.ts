/**
 * Fire and the fire brigade on a page. What somebody sets on fire goes up, and nothing burns here before there is news of it. Who goes into
 * a building with a hose only the owner's device knows: it says what this player sees of that.
 */
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { PageTown } from "../../room/pagetown";
import type { Near } from "../../room/wire/near";
import type { Jet } from "../../traffic/brigade";
import { Fires } from "./rules";

export class FiresOnPage extends Fires {
  declare protected readonly town: PageTown;
  /** The hoses of the fire brigade, on the floor this player looks at. */
  private lines: Near["hoses"] = [];

  override light(tree: Kerb) {
    if (!tree.stays && this.town.once(tree.key)) this.town.send(["light", tree.key]);
  }
  /** Only to look at: what gets wet, the owner's device says. */
  override spray(car: Loose): Jet {
    return this.jetOf(car);
  }
  override hosesFor(): Near["hoses"] {
    return this.lines;
  }
  hears(hoses: Near["hoses"]) {
    this.lines = hoses;
  }
}
