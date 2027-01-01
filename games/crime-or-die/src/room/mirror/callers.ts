/**
 * Who walks in and out of the shops, on a page. Nobody does that by themselves here: it says who went out of a door, and hears from the
 * owner's device who comes in and where everybody ran out.
 */
import { lookFrom } from "../../people/dressed";
import { Callers } from "../../play/callers";
import type { Guest } from "../../play/guest";
import { HASTES, type Leaver } from "../../shops/comings";
import type { Inside } from "../../shops/inside";
import type { Happenings } from "../happening";
import type { PageTown } from "../pagetown";

export class CallersOnPage extends Callers {
  declare protected readonly town: PageTown;

  /** Only this page knows that, and only the town can let them walk on over the street. */
  override sees(_by: Guest, place: Inside, { door, who, trip, haste }: Leaver) {
    const which = Number.isFinite(trip) ? trip : 0;
    this.town.send(["leaves", place.id, door, who, which, HASTES.indexOf(haste)]);
  }
}

export const CALLERS = {
  fled(page, e) {
    page.systems.callers.fled(e.shop);
    page.me?.hearsOf(e.shop, e.x, e.y);
  },
  caller(page, e) {
    const look = lookFrom(e);
    const caller = look && { slot: e.slot, trip: e.trip, look };
    if (caller) page.systems.callers.met(e.shop, caller);
    if (caller) page.me?.knows(e.shop)?.comings.welcomes(caller, e.door);
  },
} satisfies Partial<Happenings>;
