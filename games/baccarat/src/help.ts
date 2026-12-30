/** How good something is, for who wants help: out of what this page may know, and nothing more. Pure. */
import {
  bankChoice,
  type Chances,
  type Choices,
  digit,
  HIDDEN,
  helpFor,
  kindOf,
  LINES,
  linesOf,
  type May,
  sideChoice,
  worth,
} from "@games/cards/baccarat";
import { AGAINST, OWN } from "./bank";
import { chancesFor } from "./squeeze";
import { facesOf, type Side, squareOf, type View } from "./state";

/** Of the card in the hand: how often you win when it is worth this, and how often nobody does. Null: nothing to say. */
export type Good = (worthOf: number) => Chances;

/** The side that you hope for: the one with your money on it, or else the one whose card is open. */
export function sideOf(view: View, own: number): Side {
  const bet = view.squeeze.bets[own];
  if (bet) return bet.side;
  return view.squeeze.hands[0].some(({ id }) => id === view.bend?.id) ? 0 : 1;
}

export function goodFor(view: View, own: number): Good | null {
  const { config, phase, bend, peek, bank, nines } = view;
  if (phase !== "bend" || !bend || !peek) return null;
  if (config.mode === "squeeze") {
    const side = sideOf(view, own);
    return (w) => chancesFor({ ...view, peek: { ...peek, may: [w === 0 ? 10 : w] } }, side);
  }
  if (config.mode === "nines") {
    const has = digit(facesOf(nines.bank.slice(0, nines.opened)));
    // Before the second card it says nothing yet.
    if (nines.opened === 0 || own < 0) return null;
    const lines = linesOf(squareOf(nines.squares[own] ?? []));
    return (w) => {
      const end = (has + w) % 10;
      const win = lines.filter(({ total }) => total > end).length / LINES.length;
      return { win, tie: 0 };
    };
  }
  // The third card of your own bank: what they have you can only guess.
  const mine = bank.hands[OWN].slice(0, 2);
  if (bank.holder !== own || mine.length < 2 || !bank.hands[OWN].some((c) => c.id === bend.id)) {
    return null;
  }
  const has = digit(facesOf(mine));
  return (w) => bankChoice((has + w) % 10, thirdOf(view)).stay;
}
/** What their third card is worth, or null: they stayed. */
const thirdOf = ({ bank }: View): number | null => {
  const card = bank.hands[AGAINST][2]?.card ?? HIDDEN;
  return card === HIDDEN ? null : worth(kindOf(card));
};

/** One more card, or not: how often each of them wins. Null: it is not your choice. */
export function choicesFor(view: View, own: number): (Choices & { has: number }) | null {
  const { bank, phase } = view;
  if (phase !== "choose" || own < 0) return null;
  const side = bank.asks ?? AGAINST;
  if ((side === OWN ? bank.holder : bank.leader) !== own) return null;
  const has = digit(facesOf(bank.hands[side].slice(0, 2)));
  return { has, ...(side === OWN ? bankChoice(has, thirdOf(view)) : sideChoice(has)) };
}

/** How good every free place is for the card in your hand, from 0 to 1. */
export function placesFor(view: View, own: number, may: May | null): ReadonlyMap<number, number> {
  const square = squareOf(view.nines.squares[own] ?? []);
  return may ? helpFor(square, may) : new Map();
}
