/**
 * One swing of the wheel, as everybody hears of it. It is a few numbers, and every page makes the same swing of it, to the
 * last bit. Where it ends is drawn when it is let go, and nobody can choose anything any more. Pure.
 */
import { GameError } from "@games/game";
import {
  evenly,
  feelOf,
  findSwing,
  letGo,
  pegAt,
  type Stand,
  type Swing,
  standIn,
} from "@games/wheels/upright";

/** Turns a second. Softer is no swing: it would not go round once, and then not every wedge is within reach. */
export const [LEAST, MOST] = [0.5, 1.9] as const;
/** So long (ms) after everybody can see where it ends, the page says it. */
export const TELLS = 350;

/** Where the wheel hangs: the place under the leather, and the peg before its tip. */
export interface Hangs {
  at: number;
  peg: number;
}
export interface Roll {
  /** The first one is 1. */
  id: number;
  /** Whose hand it was. */
  seat: number;
  stops: number;
  from: Hangs;
  speed: number;
  /** Where it ends, and the seed to find the wheel that does that by itself. Null: nothing was drawn, the hand did it. */
  drawn: { wedge: number; seed: number } | null;
  wedge: number;
  end: Hangs;
  /** When it was let go, on the clock of the server, and how many ms later everybody can see where it ends, and it stands. */
  at: number;
  sure: number;
  lasts: number;
}

const wheels = new Map<number, readonly number[]>();
export function pegsOf(stops: number): readonly number[] {
  const known = wheels.get(stops) ?? evenly(stops);
  wheels.set(stops, known);
  return known;
}
export const hangsIn = (stops: number, wedge: number): Hangs => {
  const { at, peg } = standIn(pegsOf(stops), wedge);
  return { at, peg };
};

/** The swing itself, from the numbers. Finding a drawn one takes some 10 ms: a page does it in parts (`seekSwing`). */
export function swingOf({ from, speed, stops, drawn }: Omit<Roll, "id" | "at">): Swing {
  const start: Stand = { ...from, speed };
  const [pegs, feel] = [pegsOf(stops), feelOf(stops)];
  return drawn ? findSwing(start, pegs, feel, drawn) : letGo(start, pegs, feel);
}
export function rollOf(
  how: Pick<Roll, "id" | "seat" | "stops" | "from" | "speed" | "drawn">,
  now: number,
): Roll {
  const swing = swingOf({ ...how, wedge: 0, end: how.from, sure: 0, lasts: 0 });
  return {
    ...how,
    ...{ wedge: swing.wedge, end: { at: swing.end.at, peg: swing.end.peg }, at: now },
    ...{ sure: Math.round(swing.sure * 1000), lasts: Math.round(swing.lasts * 1000) },
  };
}
/** When the room goes on. */
export const toldAt = (roll: Roll): number => roll.at + roll.sure + TELLS;

/**
 * What a page says of its swing. It comes from somebody else's computer, so it can be anything. The hand may have turned the
 * wheel a bit before it let go.
 */
export function readSwing(
  { speed, from }: { speed: unknown; from: unknown },
  stand: Hangs,
  stops: number,
): { speed: number; from: Hangs } {
  if (typeof speed !== "number" || !(Math.abs(speed) >= LEAST && Math.abs(speed) <= MOST)) {
    throw new GameError("Swing it harder");
  }
  const { at, peg } = (from ?? {}) as Partial<Hangs>;
  const [pegs, { touch }] = [pegsOf(stops), feelOf(stops)];
  const free = touch / stops + 1e-6;
  const fits =
    typeof at === "number" &&
    typeof peg === "number" &&
    Number.isInteger(peg) &&
    Math.abs(at - stand.at) <= 3 &&
    at >= pegAt(pegs, peg) - free &&
    at <= pegAt(pegs, peg + 1) + free;
  return { speed, from: fits ? { at, peg } : stand };
}

/** The wedges that come under the leather on the way, in their order. The one it began in is not one of them. */
export function passedBy({ from, end, stops }: Pick<Roll, "from" | "end" | "stops">): number[] {
  const way = end.peg < from.peg ? -1 : 1;
  return Array.from({ length: Math.abs(end.peg - from.peg) }, (_, k) => {
    const peg = from.peg + way * (k + 1);
    return ((peg % stops) + stops) % stops;
  });
}
