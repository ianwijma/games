/**
 * What a message says about something on a deck, for a page where that ship is somewhere else by now.
 */
import type { Loose } from "../../play/loose";
import { CRAFT, type Told } from "../../traffic/ferries";
import type { Near } from "../wire";
import type { ThisPage } from "./piece";



  /**
   * A message says where a fire or a bag was on the map when it left. A ship that sails is somewhere else here: a bit behind the
   * messages, or ahead of them for who steers it. So on a deck it comes on the same spot of that deck.
   */
  export function deckOf(page: ThisPage, 
    t: number,
    near: Near,
  ): <T extends { x: number; y: number; h?: number }>(o: T) => T {
    const decks = page.ships.all.flatMap((v) => {
      const id = page.cars.get(v.car as Loose)?.id;
      const then = near.cars.find((c) => c.id === id && c.id !== 0);
      return then ? [{ v, then }] : [];
    });
    return (o) => {
      for (const { v, then } of decks) {
        const at = v.carries(o.h ?? v.plan.deck) ? v.since(then, o.x, o.y) : null;
        if (at) return { ...o, x: at[0], y: at[1] };
      }
      // Of a ferry the clock says where it was, and where it is.
      const { ferries } = page.flow;
      const at = ferries.shift(o.x, o.y, o.h ?? CRAFT.deck, t, page.ships.clock ?? page.now);
      return at ? { ...o, x: at.x, y: at.y } : o;
    };
  }

  /** What a message said about something, on the deck of a ferry as it lies now: see `Ferries.sailed`. */
  export function afloat<S extends Told>(page: ThisPage, s: S, now: number): S {
    return page.flow.ferries.sailed(s, page.ships.clock ?? now);
  }
