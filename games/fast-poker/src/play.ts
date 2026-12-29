/** The table of the site on one page: the shared one of `@games/cards/poker`, in the look of this game. */
import { createPokerPlay, type PokerPlay, siteLook } from "@games/cards/poker";
import { copyOf } from "@games/react";
import type { Paint } from "@games/stage";
import { scenery } from "./look";

export { momentOf, type PokerHud as Hud } from "@games/cards/poker";

export interface Play extends PokerPlay {
  /** For somebody who tells us what is wrong. */
  picture(): HTMLCanvasElement | null;
}

export function createPlay(
  canvas: HTMLCanvasElement,
  {
    cardBack,
    own,
    ...how
  }: {
    cardBack: Paint;
    /** Your seat, or -1 when you only look. */
    own: number;
    seats: readonly number[];
    /** Nothing moves. */
    calm: boolean;
    /** You lift your own cards. Else they turn over for you. */
    lift: boolean;
    /** Nobody else at the table waits, so a finger may hurry it. */
    alone: boolean;
  },
): Play {
  const look = siteLook(cardBack);
  const table = createPokerPlay(canvas, { ...how, look, scenery, own: own < 0 ? null : own });
  // What it has are getters too, and those have to stay so.
  return Object.defineProperties(
    { picture: () => (table.again() ? copyOf(canvas) : null) },
    Object.getOwnPropertyDescriptors(table),
  ) as Play;
}
