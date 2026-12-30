/** What a slot machine says below its drums. Pure. */
import { type Advice, insteadOf, PULLS, ready, type Worth, wordsOf } from "@games/wheels/slots";
import type { Level } from "../../casino/house";
import { type Bought, MACHINES, PARTS } from "../../casino/slots";
import { dollars } from "../casinoparts";

/** What a part of a card is worth in dollars. */
export const partsOf = (parts: number, price: number): number => (parts * price) / PARTS;

/** What a square just paid. */
export function paidText(much: number, { lines, full }: Pick<Worth, "lines" | "full">): string {
  const why = full
    ? "a full card!"
    : lines.length > 1
      ? `${lines.length} lines!`
      : lines.length === 1
        ? "a line!"
        : "";
  return `+${dollars(much)}${why ? `, ${why}` : ""}`;
}
/** When a card is over: what came out of it, beside what it cost. */
export const overText = ({ won, price }: Pick<Bought, "won" | "price">): string =>
  `This card paid ${dollars(won)} of ${dollars(price)}`;

/** The advice in words. The rules count in parts of a card, and a player in dollars. */
export function adviceText(
  level: Level,
  { card, price }: Pick<Bought, "card" | "price">,
  advice: Advice,
): string {
  const rules = MACHINES[level];
  if (advice.do === "hold") {
    const extra = card.held.flatMap((on, i) => (on && !advice.drums.includes(i) ? [i] : []));
    const missing = advice.drums.some((i) => !card.held[i]);
    if (!missing && extra.length > 0) return insteadOf(rules, card, advice, extra);
    if (!missing && advice.drums.length > 0) return "Now pull the others again";
  }
  const words = wordsOf(rules, card, advice);
  return words.replace(/(\d+)\u00a0coins/, (_, parts) => dollars(partsOf(Number(parts), price)));
}
/** What they can do now, for who needs no advice. */
export function nextText(level: Level, { card, won }: Pick<Bought, "card" | "won">): string {
  if (card.pulls === PULLS) return won > 0 ? `${dollars(won)} so far` : "Pull the lever";
  const squares = ready(MACHINES[level], card).length;
  if (squares === 1) return "Tap the task that lights up, or pull on";
  if (squares > 1) return `Tap one of ${squares} tasks, or pull on`;
  return card.pulls > 0 ? "Hold what you like" : "Nothing on the line";
}
