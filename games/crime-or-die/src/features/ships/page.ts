/**
 * The ships on a page. Where one is the owner's device says, as of every loose car. What a message says about something on a deck comes on
 * the same spot of that deck here, where that ship is somewhere else by now. And what somebody pulls open goes up as a report.
 */
import type { Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { PageTown } from "../../room/pagetown";
import type { Near } from "../../room/wire/near";
import { CRAFT, type Told } from "../../traffic/ferries";
import { Ships } from "./rules";

export class ShipsOnPage extends Ships {
  declare protected readonly town: PageTown;
  /**
   * A message says where a fire or a bag was on the map when it left. A ship that sails is somewhere else here: a bit behind the
   * messages, or ahead of them for who steers it. So on a deck it comes on the same spot of that deck.
   */
  deckOf(t: number, near: Near): <T extends { x: number; y: number; h?: number }>(o: T) => T {
    const { town } = this;
    const decks = this.all.flatMap((v) => {
      const id = town.numberOf(v.car as Loose);
      const then = near.cars.find((c) => c.id === id && c.id !== 0);
      return then ? [{ v, then }] : [];
    });
    return (o) => {
      for (const { v, then } of decks) {
        const at = v.carries(o.h ?? v.plan.deck) ? v.since(then, o.x, o.y) : null;
        if (at) return { ...o, x: at[0], y: at[1] };
      }
      // Of a ferry the clock says where it was, and where it is.
      const { ferries } = town.flow;
      const at = ferries.shift(o.x, o.y, o.h ?? CRAFT.deck, t, this.clock ?? town.now);
      return at ? { ...o, x: at.x, y: at.y } : o;
    };
  }
  /** What a message said about something, on the deck of a ferry as it lies now: see `Ferries.sailed`. */
  afloat<S extends Told>(s: S, now: number): S {
    return this.town.flow.ferries.sailed(s, this.clock ?? now);
  }
  /** What is in it the owner's device says. */
  override opens(_by: Guest, box: Loose) {
    const ref = this.town.refTo(box);
    if (this.town.once(`box:${ref}`)) this.town.send(["unbox", ref]);
  }
}
