/**
 * One swing of the wheel, as everybody hears of it. It is a few numbers, and every page makes the same swing of it, to the
 * last bit. Where it ends is drawn when it is let go, and nobody can choose anything any more. Pure.
 */
import { GameError } from "@games/game";
import { type Hangs, hangsFrom, LEAST, MOST, type Swung, swingOf } from "@games/wheels/upright";

/** So long (ms) after everybody can see where it ends, the page says it. */
export const TELLS = 350;

export interface Roll extends Swung {
  /** The first one is 1. */
  id: number;
  /** Whose hand it was. */
  seat: number;
  stops: number;
  wedge: number;
  end: Hangs;
  /** When it was let go, on the clock of the server, and how many ms later everybody can see where it ends, and it stands. */
  at: number;
  sure: number;
  lasts: number;
}

export function rollOf(
  how: Pick<Roll, "id" | "seat" | "stops" | "from" | "speed" | "drawn">,
  now: number,
): Roll {
  const swing = swingOf(how, how.stops);
  return {
    ...how,
    ...{ wedge: swing.wedge, end: { at: swing.end.at, peg: swing.end.peg }, at: now },
    ...{ sure: Math.round(swing.sure * 1000), lasts: Math.round(swing.lasts * 1000) },
  };
}
/** When the room goes on. */
export const toldAt = (roll: Roll): number => roll.at + roll.sure + TELLS;

/** What a page says of its swing. It comes from somebody else's computer, so it can be anything. */
export function readSwing(
  { speed, from }: { speed: unknown; from: unknown },
  stand: Hangs,
  stops: number,
): { speed: number; from: Hangs } {
  if (typeof speed !== "number" || !(Math.abs(speed) >= LEAST && Math.abs(speed) <= MOST)) {
    throw new GameError("Swing it harder");
  }
  return { speed, from: hangsFrom(from, stand, stops) };
}

/** The wedges that come under the leather on the way, in their order. The one it began in is not one of them. */
export function passedBy({ from, end, stops }: Pick<Roll, "from" | "end" | "stops">): number[] {
  const way = end.peg < from.peg ? -1 : 1;
  return Array.from({ length: Math.abs(end.peg - from.peg) }, (_, k) => {
    const peg = from.peg + way * (k + 1);
    return ((peg % stops) + stops) % stops;
  });
}
