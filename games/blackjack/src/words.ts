/** What the screen says, in words. Pure. */
import { countOf, seatOf } from "@games/cards";
import { DEALERS, dealerOf, rulesOf, type View } from "./game";

export const number = (n: number): string => n.toLocaleString("en");

/** A chance as people say it. It is measured, so it is never more exact than this. */
export function oftenText(chance: number): string {
  if (chance >= 0.45) return "about half of the evenings";
  const many = 1 / chance;
  const step = many < 10 ? 1 : many < 100 ? 5 : 50;
  return `about 1 evening in ${number(Math.round(many / step) * step)}`;
}

/** What a hand counts: "7 / 17" as long as an ace can still be both, and 17 when it is `done`. */
export function sumText(cards: readonly number[], done: boolean): string {
  if (cards.length === 0) return "";
  const { sum, soft } = countOf(cards);
  return soft && sum < 21 && !done ? `${sum - 10} / ${sum}` : String(sum);
}

export interface Told {
  /** What you won or lost, or that it was a draw. */
  much: string;
  /** Why, when there is something to say about it. */
  why: string;
  how: "won" | "lost" | "draw";
}

/** What came of this round for you. Null: you were not in it. */
export function toldOf(view: View, seat: number): Told | null {
  const { table } = view;
  const own = seatOf(table, seat);
  if (table.phase !== "paid" || !own || own.hands.length === 0) return null;
  const won = own.hands.reduce((sum, h) => sum + h.got - h.bet, 0);
  const has = (outcome: string) => own.hands.some((h) => h.outcome === outcome);
  const over = countOf(table.dealer).sum > 21;
  const all = table.seats.filter((s) => s.hands.length > 0);
  const together = all.length > 1 && all.every((s) => s.hands.every((h) => h.got > h.bet));
  const { name } = dealerOf(view);
  const rules = rulesOf(view);
  let why = "";
  if (has("natural")) why = "An ace with a ten!";
  else if (has("many")) why = rules.many === 5 ? "Five cards!" : "Six cards!";
  else if (won > 0 && over) why = `${name} is over 21${together ? ": all of you win" : ""}`;
  else if (won > 0 && together) why = "All of you win";
  else if (won < 0 && own.hands.every((h) => countOf(h.cards).sum > 21)) why = "Over 21";
  else if (won < 0 && !rules.draws && !over && same(view, seat)) why = `A draw is for ${name}`;
  return {
    much: won > 0 ? `+${number(won)}` : won < 0 ? `−${number(-won)}` : "Draw",
    ...{ why, how: won > 0 ? "won" : won < 0 ? "lost" : "draw" },
  };
}
const same = ({ table }: View, seat: number) =>
  (seatOf(table, seat)?.hands ?? []).some(
    (h) => h.outcome === "lost" && countOf(h.cards).sum === countOf(table.dealer).sum,
  );

/** The end of the evening, in one line. */
export function endText(view: View, alone: boolean): string {
  if (view.tray === 0) return alone ? "You broke every bank!" : "Together you broke every bank!";
  // Only those that you really played against.
  const beaten = view.dealer - view.config.first;
  if (beaten === 0) return `${dealerOf(view).name} has all your chips`;
  const last = DEALERS[view.dealer - 1]?.name;
  return beaten === 1
    ? `You got past ${last}`
    : `You got past ${beaten} dealers, up to ${dealerOf(view).name}`;
}
