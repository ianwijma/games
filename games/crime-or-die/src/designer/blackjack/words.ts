/** What the blackjack table says in words, and which seats its picture has. Pure. */
import {
  countOf,
  gotOf,
  handId,
  type Phase,
  putOf,
  type Seat,
  seatOf,
  type TableView,
} from "@games/cards";
import type { BlackjackView } from "../../casino/blackjack";
import { dollars, sumText } from "../casinoparts";

/** What a hand counts: "7 / 17" as long as an ace can still be both, and 17 when it is `done`. */
export function countText(cards: readonly number[], done: boolean): string {
  if (cards.length === 0) return "";
  const { sum, soft } = countOf(cards);
  return soft && sum < 21 && !done ? `${sum - 10} / ${sum}` : `${sum}`;
}

/** What came of this round for them, once they have seen it. Null: they were not in it. */
export function endText({ cards, seat }: Pick<BlackjackView, "cards" | "seat">): string | null {
  const own = seatOf(cards, seat);
  if (cards.phase !== "paid" || !own || own.hands.length === 0) return null;
  const won = gotOf(own) - putOf(own);
  if (won === 0) return "A draw. You keep your bet";
  if (won < 0) {
    const over = own.hands.every((h) => countOf(h.cards).sum > 21);
    return `${over ? "Over 21. " : ""}You lose ${dollars(-won)}`;
  }
  const has = (what: string) => own.hands.some((h) => h.outcome === what);
  const all = cards.seats.filter((s) => s.hands.length > 0);
  const over = countOf(cards.dealer).sum > 21;
  const together = all.length > 1 && all.every((s) => gotOf(s) > putOf(s));
  const why = has("natural")
    ? "Blackjack!"
    : has("many")
      ? "Six cards!"
      : over
        ? `Dealer over 21${together ? ", all win!" : "!"}`
        : together
          ? "All of you win!"
          : "You win";
  return `${why} ${sumText(won)}`;
}
/** The same for a friend, short enough for below their name. */
export function mateText(own: Seat | null): string {
  if (!own || own.hands.length === 0) return "";
  const won = gotOf(own) - putOf(own);
  return won === 0 ? "draw" : sumText(won);
}

/** How much lies on each of their hands, by its `handId`. Before the cards it is one bet. */
export function betsOf(own: Seat, phase: Phase): (readonly [id: string, much: number])[] {
  if (phase === "bet") return own.bet > 0 ? [[handId(own.seat, 0), own.bet]] : [];
  return own.hands.map((h, n) => [handId(own.seat, n), h.bet] as const);
}

const empty = (seat: number): Seat => ({ seat, bet: 0, last: 0, ready: false, hands: [] });
/**
 * The table with exactly these seats. A picture is made for the friends who sat there then: whoever comes or goes in the middle
 * of a round is in the next one, and nothing jumps.
 */
export const withSeats = (table: TableView, seats: readonly number[]): TableView => ({
  ...table,
  seats: seats.map((seat) => seatOf(table, seat) ?? empty(seat)),
});
