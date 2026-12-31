/** What the poker table says in words, and which seats its picture has. Pure. */
import {
  alive,
  type PokerView as Cards,
  DEAREST,
  type Did,
  handText,
  handWorth,
  type PokerChoice,
  type PokerSeatView,
  pokerSeat,
  type SeatSaid,
} from "@games/cards/poker";
import { GUESTS } from "../../casino/pokerguests";
import type { PokerView } from "../../casino/pokerview";
import { dollars, sumText } from "../casinoparts";

type Names = readonly { id: string; name: string }[];

/** Who sits there: a friend, or one of the guests of the house. */
export function nameAt({ mates, guests }: PokerView, friends: Names, seat: number): string {
  const guest = guests.find(([at]) => at === seat);
  if (guest) return GUESTS[guest[1]]?.name ?? "Somebody";
  const id = mates.find(([at]) => at === seat)?.[1];
  return friends.find((m) => m.id === id)?.name ?? "Somebody";
}

const small = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);
/** What somebody has with the cards on the table. Nothing when they hide them. */
export const handOf = (cards: readonly number[], board: readonly number[]): string =>
  cards.length < 2 || cards.some((c) => c < 0) ? "" : handText(handWorth([...cards, ...board]));

/** Two words at most, because four of them stand beside each other. In the order of `KINDS`. */
const SHORT = [
  ...["High card", "A pair", "Two pair", "Three", "Straight"],
  ...["Flush", "Full house", "Four", "Str. flush"],
];
const DID: Readonly<Record<Did, string>> = {
  ...{ "": "", thinks: "thinks", chose: "ready", out: "out", stay: "stays", double: "doubles" },
  ...{ all: "all in", won: "", lost: "" },
};
/** What stands under a name: what they did, or what they have as soon as that lies open. `rest`: nobody plays yet. */
export function underName(
  own: PokerSeatView,
  said: SeatSaid,
  board: readonly number[],
  rest = false,
): string {
  if (!own.plays) return rest ? "" : "looks on";
  if (said.did === "won") return sumText(said.got - own.put);
  if (said.did !== "out" && said.cards.length === 2 && board.length >= 3) {
    return SHORT[handWorth([...said.cards, ...board]).kind] ?? "";
  }
  return DID[said.did];
}

/** Who has the pot, once everybody has seen it. Short: it has to fit on one line of a phone. */
export function endText(table: PokerView, friends: Names): string {
  const { cards, seat } = table;
  const still = alive(cards);
  if (still.length === 0) return "Everybody is out. The pot stays";
  const winners = still.filter((s) => s.got > 0);
  const own = pokerSeat(cards, seat);
  if (own && own.got > 0) {
    const net = sumText(own.got - own.put);
    if (winners.length > 1) return `You share it, ${net}`;
    return `${still.length > 1 ? handOf(own.cards, cards.board) : "All of them went"}! ${net}`;
  }
  const best = winners.reduce<PokerSeatView | null>((a, b) => (a && a.got >= b.got ? a : b), null);
  if (!best) return "";
  const what = small(handOf(best.cards, cards.board));
  const name = nameAt(table, friends, best.seat);
  if (winners.length > 1) return `They share it: ${what}`;
  return still.length > 1 && what ? `${name}: ${what}` : `${name} wins`;
}
/** They won something with this hand. */
export const hasWon = ({ cards, seat }: Pick<PokerView, "cards" | "seat">): boolean => {
  const own = pokerSeat(cards, seat);
  return own !== null && own.got > own.put;
};

/** What a hand costs, for who sits down. */
export const costText = (first: number): string =>
  `In for ${dollars(first)}. A hand costs ${dollars(first * DEAREST)} at most`;
/** Who doubled, and what that asks of you. */
export function doubledText(table: PokerView, friends: Names): string {
  const who = table.cards.seats.filter((s) => s.doubled).map((s) => nameAt(table, friends, s.seat));
  return `${who.length > 2 ? `${who.length} of them` : who.join(" and ")} doubled. Follow, or go?`;
}

const empty = (seat: number): PokerSeatView => ({
  ...{ seat, plays: false, out: false, all: false, cards: [], choice: null, under: null },
  ...{ asked: false, doubled: false, put: 0, got: 0, back: 0, open: false, chose: false },
});
/**
 * The table with exactly these seats. A picture is made for who sat there then: whoever comes or goes in the middle of a hand is in
 * the next one, and nothing jumps.
 */
export const withSeats = (cards: Cards, seats: readonly number[]): Cards => ({
  ...cards,
  seats: seats.map((seat) => pokerSeat(cards, seat) ?? empty(seat)),
});
/** The table as it will be when the owner's device has heard what they chose: their cup goes down at once. */
export const foreseePick = (cards: Cards, seat: number, choice: PokerChoice): Cards => ({
  ...cards,
  seats: cards.seats.map((s) =>
    s.seat === seat && s.asked && s.choice === null ? { ...s, choice, chose: true } : s,
  ),
});
