/**
 * A swing as everybody hears of it: a few numbers, and every page makes the same swing of them, to the last bit. Where it ends is
 * drawn when somebody lets go, and from then on nobody can choose anything any more. Pure.
 */
import {
  evenly,
  type Feel,
  feelOf,
  findSwing,
  letGo,
  pegAt,
  type Stand,
  type Swing,
  standIn,
} from "./turn";

/** Turns a second. Softer is no swing: it would not go round once, and then not every wedge is within reach. */
export const [LEAST, MOST] = [0.5, 1.9] as const;

/** Where the wheel hangs: the place under the leather, and the peg before its tip. */
export interface Hangs {
  at: number;
  peg: number;
}
export interface Swung {
  from: Hangs;
  speed: number;
  /** Where it ends, and the seed to find the wheel that does that by itself. Null: nothing was drawn, the hand did it. */
  drawn: { wedge: number; seed: number } | null;
}

const wheels = new Map<number, readonly number[]>();
/** The pegs of a wheel with so many wedges that are all as wide. Always the same list. */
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
export function swingOf(
  { from, speed, drawn }: Swung,
  stops: number,
  feel: Feel = feelOf(stops),
): Swing {
  const start: Stand = { ...from, speed };
  const pegs = pegsOf(stops);
  return drawn ? findSwing(start, pegs, feel, drawn) : letGo(start, pegs, feel);
}

/**
 * From where a page says that it swung. That comes from somebody else's computer, so it can be anything. A hand may have turned the
 * wheel a bit before it let go, and when this cannot be, it hung where it hangs.
 */
export function hangsFrom(from: unknown, stand: Hangs, stops: number): Hangs {
  const { at, peg } = (from ?? {}) as Partial<Hangs>;
  const pegs = pegsOf(stops);
  const free = feelOf(stops).touch / stops + 1e-6;
  const fits =
    typeof at === "number" &&
    typeof peg === "number" &&
    Number.isInteger(peg) &&
    Math.abs(at - stand.at) <= 3 &&
    at >= pegAt(pegs, peg) - free &&
    at <= pegAt(pegs, peg + 1) + free;
  return fits ? { at, peg } : { at: stand.at, peg: stand.peg };
}
