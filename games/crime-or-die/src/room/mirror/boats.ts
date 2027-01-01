/** The boats on a page: how one is held goes up as a report, and what the town says of it comes in here. */
import { type Moor, ROPE } from "../../drive/drift";
import { Boats } from "../../play/boats";
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { PageTown } from "../pagetown";

export class BoatsOnPage extends Boats {
  declare protected readonly town: PageTown;
  /** When this page itself tied a boat up or let it go. */
  private readonly heldAt = new WeakMap<Loose, number>();

  override moors(who: Guest, car: Loose, moor: Moor | null) {
    super.moors(who, car, moor);
    const { town } = this;
    town.send(["moor", town.refTo(car), moor?.rope ?? -1, car.x, car.y]);
    // The news of now still says how it was.
    this.heldAt.set(car, town.now);
  }
  /** The town says how a boat is held. Where its anchor lies is about where the boat is now. */
  holds(car: Loose, how: "tie" | "anchor" | null) {
    if (this.town.now - (this.heldAt.get(car) ?? Number.NEGATIVE_INFINITY) < 2) return;
    if (how === null) car.moor = null;
    else car.moor ??= { x: car.x, y: car.y, rope: how === "tie" ? 0 : ROPE };
  }
  /** A wreck that goes down does that here as well, all of them in `step` of `Mirror`. When it is gone the owner's device says. */
  override goesUnder() {}
}
