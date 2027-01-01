/** For the tests of the cars that take the ferry, `rules*.test.ts`: one turn of them, and spots at sea. The sea is in `testferrycars.ts`. */
import { vi } from "vitest";
import { lineOf, type Sea, sea } from "./testferrycars";

export type Place = ReturnType<typeof sea>;

// --- Each rule by itself ---

/** It is that moment, and only the cars of the ferry have their turn. */
export function ticks(place: Place, now = place.flow.now) {
  Object.assign(place.flow, { now, time: now });
  place.game.tick();
}
/** Somewhere that no ship and no landing is close to. */
export const AWAY = [-9e4, -9e4] as const;

/** A place in the lanes with room for one more, a road without traffic, and nobody who waits yet. */
export function gate(more: Sea = {}) {
  const place = sea({ cars: 0.5, before: 30, ...more });
  ticks(place);
  const own = lineOf(place.game, more.line ?? 0);
  const side = own.sides[more.end ?? 0];
  const { gateway } = side;
  if (!gateway) throw new Error("There is no road there");
  const empty = () => {
    place.flow.bodies = [];
    place.flow.mark();
    side.queue = [];
    side.next = 0;
  };
  empty();
  vi.spyOn(own, "wants").mockReturnValue(6);
  return { ...place, place, own, side, gateway, empty };
}
