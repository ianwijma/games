/**
 * The wheel: what a gift card is for. It has eight equal parts, so what a player sees is how likely it is.
 * Pure, as `game.ts`.
 */
import { type Dice, FLAPS, type Game, newChips, type Rules, STOPS } from "./game";

export type WheelPart =
  | { what: "chips"; chips: number }
  /** The side flaps close, all your stops are back, a gold token comes, or a tower. */
  | { what: "flaps" | "stops" | "token" | "tower" };

/** So many parts. */
export const PARTS = 8;

/** What is on it, clockwise. A machine without one of those things has chips there. */
export function wheelOf({ flaps, stops, token, towers }: Rules): WheelPart[] {
  const chips = (chips: number): WheelPart => ({ what: "chips", chips });
  return [
    chips(20),
    flaps ? { what: "flaps" } : chips(10),
    chips(10),
    token ? { what: "token" } : chips(30),
    chips(20),
    stops ? { what: "stops" } : chips(10),
    chips(40),
    towers ? { what: "tower" } : chips(60),
  ];
}

/**
 * Somebody won a gift card. Where it stops is known at once, and kept: whoever closes the page while it turns
 * gets their prize the next time.
 */
export const spin = (game: Game, dice: Dice) => game.spins.push(dice(PARTS));

/** It stands still: what you get. `rain`: chips that fall on the table. */
export function takePrize(
  game: Game,
  dice: Dice,
  rules: Rules,
): { part: WheelPart; rain: number[] } | null {
  const part = wheelOf(rules)[game.spins.shift() ?? -1];
  if (!part) return null;
  if (part.what === "chips") return { part, rain: newChips(part.chips, dice) };
  if (part.what === "flaps") game.flaps = FLAPS;
  if (part.what === "stops") game.stops = STOPS;
  if (part.what === "token") game.tokens++;
  if (part.what === "tower") game.owed.push("wheel");
  return { part, rain: [] };
}
