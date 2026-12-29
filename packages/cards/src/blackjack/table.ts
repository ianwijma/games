/**
 * The rules of blackjack against a dealer, for one or more at a table. Plain JSON and pure functions.
 *
 * It knows no clock and no wallet. The game that uses it says when time is up (`finish`, `clear`),
 * and takes and gives the money that these functions name.
 *
 * Nobody waits for somebody else: whoever asks for a card gets it at once, and the dealer plays when
 * all of them are done.
 */
import { type Dice, draw, HIDDEN, openShoe, type Shoe, tidy } from "../cards";
import { countOf, isBust, isNatural } from "./count";

export interface Rules {
  decks: number;
  /** The shoe is shuffled again when less than this part of it is left. */
  least: number;
  double: boolean;
  /** Two cards of the same worth may become two hands, once in a round. */
  split: boolean;
  /** How many times the bet an ace with a ten wins. */
  natural: number;
  /** With so many cards and not over 21 a hand has won, whatever the dealer has. 0: never. */
  many: number;
  /** The dealer draws until they have this much. */
  stands: number;
  /** As much as the dealer is a draw, and the bet comes back. False: then the dealer has won. */
  draws: boolean;
  /** Both cards of the dealer lie face up from the beginning. */
  open: boolean;
}

export const RULES: Rules = {
  decks: 4,
  least: 0.25,
  double: true,
  split: true,
  natural: 1.5,
  many: 6,
  stands: 17,
  draws: true,
  open: false,
};

/** `natural`: with an ace and a ten. `many`: with so many cards that it won by that. */
export type Outcome = "lost" | "draw" | "won" | "natural" | "many";
export type Choice = "hit" | "stand" | "double" | "split";
/**
 * - bet: chips go on the table.
 * - turn: everybody who still plays chooses, each at their own pace.
 * - paid: the dealer has played, and all is known. A page takes its time to show it.
 */
export type Phase = "bet" | "turn" | "paid";

export interface Hand {
  bet: number;
  cards: number[];
  /** It came out of a split: 21 with two cards is then nothing special. */
  split: boolean;
  doubled: boolean;
  /** No more cards. */
  done: boolean;
  /** Known as soon as nothing can change it. Over 21 is lost at once. */
  outcome: Outcome | null;
  /** What comes back, with their own bet in it. Known when the dealer has played. */
  got: number;
}

export interface Seat {
  seat: number;
  /** What lies in front of them before the cards come. */
  bet: number;
  /** What they had on it the last time, for "Again". */
  last: number;
  /** No more chips: as far as they are concerned the cards can come. */
  ready: boolean;
  /** Empty: they are not in this round. Two after a split, and the first one goes first. */
  hands: Hand[];
}

export interface Table {
  round: number;
  phase: Phase;
  /** In the order in which they sit. */
  seats: Seat[];
  dealer: number[];
  shoe: Shoe;
}

/** What everybody may know. */
export interface TableView {
  round: number;
  phase: Phase;
  seats: Seat[];
  /** The second card is `HIDDEN` for as long as somebody can still choose. */
  dealer: number[];
  /** How full the shoe is, and how often it was shuffled. */
  shoe: { left: number; of: number; shuffles: number };
}

export const openTable = (rules: Rules, dice: Dice): Table => ({
  round: 0,
  phase: "bet",
  seats: [],
  dealer: [],
  shoe: openShoe(rules.decks, dice),
});

export const seatOf = (table: Pick<Table, "seats">, seat: number): Seat | null =>
  table.seats.find((s) => s.seat === seat) ?? null;

/** Somebody sits down. They are in from the next round. */
export function sit(table: Table, seat: number): void {
  if (seatOf(table, seat)) return;
  table.seats.push({ seat, bet: 0, last: 0, ready: false, hands: [] });
  table.seats.sort((a, b) => a.seat - b.seat);
}

/** What would be theirs if they went now: all of it before the cards, and then half of what is open. */
export function owed(table: Table, seat: number): number {
  const own = seatOf(table, seat);
  if (!own) return 0;
  if (table.phase === "bet") return own.bet;
  if (table.phase === "paid") return 0;
  return own.hands.reduce((sum, h) => sum + (h.done ? 0 : Math.floor(h.bet / 2)), 0);
}

/** They stand up. Gives back what they take with them. Look whether the round can go on: `isOver`. */
export function leave(table: Table, seat: number): number {
  const much = owed(table, seat);
  table.seats = table.seats.filter((s) => s.seat !== seat);
  return much;
}

/** More chips in front of them. Whether they have those and how many may lie there is for the game. */
export function bet(table: Table, seat: number, much: number): boolean {
  const own = seatOf(table, seat);
  if (table.phase !== "bet" || !own || own.ready || !(much > 0) || !Number.isInteger(much)) {
    return false;
  }
  own.bet += much;
  return true;
}

/** Takes all chips back. Gives how much that was. */
export function undo(table: Table, seat: number): number {
  const own = seatOf(table, seat);
  if (table.phase !== "bet" || !own) return 0;
  const back = own.bet;
  own.bet = 0;
  own.ready = false;
  return back;
}

/** They are ready for the cards. Without a bet they sit this one out. */
export function ready(table: Table, seat: number): boolean {
  const own = seatOf(table, seat);
  if (table.phase !== "bet" || !own || own.ready) return false;
  own.ready = true;
  return true;
}

const freshHand = (much: number, cards: number[], split = false): Hand => ({
  ...{ bet: much, cards, split, doubled: false, done: false, outcome: null, got: 0 },
});

/** Two cards for everybody with a bet and for the dealer. Says whether somebody plays. */
export function deal(table: Table, rules: Rules, dice: Dice): boolean {
  const playing = table.seats.filter((s) => s.bet > 0);
  if (table.phase !== "bet" || playing.length === 0) return false;
  const { shoe } = table;
  tidy(shoe, rules.least, dice);
  table.round++;
  table.phase = "turn";
  table.dealer = [];
  // That was for this deal only.
  for (const own of table.seats) own.ready = false;
  for (const own of playing) {
    own.hands = [freshHand(own.bet, [])];
    own.last = own.bet;
  }
  // One each and one for the dealer, twice: as at a real table, and as a page shows it.
  for (let k = 0; k < 2; k++) {
    for (const own of playing) own.hands[0]?.cards.push(draw(shoe, dice));
    table.dealer.push(draw(shoe, dice));
  }
  const taken = isNatural(table.dealer);
  for (const own of playing) {
    const hand = own.hands[0] as Hand;
    // With 21 the dealer says so at once, before anybody puts in more.
    if (taken || isNatural(hand.cards)) hand.done = true;
    if (!taken && isNatural(hand.cards)) hand.outcome = "natural";
  }
  if (isOver(table)) finish(table, rules, dice);
  return true;
}

/** The hand that they choose for now: the first one that is not done. */
export function handOf(own: Seat | null): Hand | null {
  return own?.hands.find((h) => !h.done) ?? null;
}

/** Can they do this now? Then what it costs them, or else null. */
export function costOf(
  table: Pick<Table, "phase" | "seats">,
  rules: Rules,
  seat: number,
  choice: Choice,
): number | null {
  const own = seatOf(table, seat);
  const hand = handOf(own);
  if (table.phase !== "turn" || !own || !hand) return null;
  if (choice === "hit" || choice === "stand") return 0;
  if (hand.cards.length !== 2) return null;
  if (choice === "double") return rules.double ? hand.bet : null;
  const [a, b] = hand.cards.map((c) => countOf([c]).sum);
  return rules.split && own.hands.length === 1 && a === b ? hand.bet : null;
}

/**
 * They choose, and get their card at once. Gives what it cost them, or null when they cannot do this
 * now. Ask `costOf` first whether they have that much. The dealer plays when this was the last one.
 */
export function choose(
  table: Table,
  rules: Rules,
  seat: number,
  choice: Choice,
  dice: Dice,
): number | null {
  const cost = costOf(table, rules, seat, choice);
  if (cost === null) return null;
  const own = seatOf(table, seat) as Seat;
  const hand = handOf(own) as Hand;
  const { shoe } = table;
  if (choice === "stand") hand.done = true;
  else if (choice === "split") {
    const second = hand.cards.pop() as number;
    hand.split = true;
    own.hands.push(freshHand(hand.bet, [second], true));
    for (const each of own.hands) {
      each.cards.push(draw(shoe, dice));
      settle(each, rules);
    }
  } else {
    if (choice === "double") {
      hand.bet += cost;
      hand.doubled = true;
    }
    hand.cards.push(draw(shoe, dice));
    settle(hand, rules);
    if (choice === "double") hand.done = true;
  }
  if (isOver(table)) finish(table, rules, dice);
  return cost;
}

/** After a card: is it over for this hand? */
function settle(hand: Hand, rules: Rules): void {
  const { sum } = countOf(hand.cards);
  if (sum > 21) hand.outcome = "lost";
  else if (rules.many > 0 && hand.cards.length >= rules.many) hand.outcome = "many";
  if (sum >= 21 || hand.outcome) hand.done = true;
}

/** Everybody is done, so the dealer can play. */
export const isOver = (table: Table): boolean =>
  table.phase === "turn" && table.seats.every((s) => handOf(s) === null);

/** The dealer needs no more cards when there is nobody left to beat. */
const fights = (hand: Hand): boolean => hand.outcome === null;

/** Time is up, or everybody is done. Whoever said nothing stands. The dealer plays, and all is known. */
export function finish(table: Table, rules: Rules, dice: Dice): void {
  if (table.phase !== "turn") return;
  const all = table.seats.flatMap((s) => s.hands);
  for (const hand of all) hand.done = true;
  if (!isNatural(table.dealer) && all.some(fights)) {
    while (countOf(table.dealer).sum < rules.stands) table.dealer.push(draw(table.shoe, dice));
  }
  for (const hand of all) {
    hand.outcome ??= against(hand, table.dealer, rules);
    // Half a chip is for who won it, and not for the house.
    hand.got = Math.ceil(hand.bet * backOf(hand.outcome, rules));
  }
  table.phase = "paid";
}

function against({ cards, split }: Hand, dealer: readonly number[], { draws }: Rules): Outcome {
  const same = draws ? "draw" : "lost";
  if (isNatural(dealer)) return isNatural(cards) && !split ? same : "lost";
  if (isBust(dealer)) return "won";
  const [own, other] = [countOf(cards).sum, countOf(dealer).sum];
  return own === other ? same : own > other ? "won" : "lost";
}

/** How many times the bet comes back. */
const backOf = (outcome: Outcome, rules: Rules): number =>
  ({ lost: 0, draw: 1, won: 2, many: 2, natural: 1 + rules.natural })[outcome];

/** What somebody gets for this round, with their own bets in it. */
export const gotOf = (own: Seat): number => own.hands.reduce((sum, h) => sum + h.got, 0);
/** What they put in for it. */
export const putOf = (own: Seat): number => own.hands.reduce((sum, h) => sum + h.bet, 0);

/** The cards go away, and there can be bets again. */
export function clear(table: Table): void {
  if (table.phase !== "paid") return;
  for (const own of table.seats) Object.assign(own, { bet: 0, ready: false, hands: [] });
  table.dealer = [];
  table.phase = "bet";
}

/** What may leave this device: not the shoe, and not the hidden card. */
export function viewOf(table: Table, { open }: Pick<Rules, "open"> = RULES): TableView {
  const { round, phase, seats, dealer, shoe } = table;
  return {
    round,
    phase,
    seats: structuredClone(seats),
    dealer: phase === "turn" && !open ? [dealer[0] ?? HIDDEN, HIDDEN] : [...dealer],
    shoe: { left: shoe.cards.length, of: shoe.decks * 52, shuffles: shoe.shuffles },
  };
}

/** The hidden card, for whoever stands where they should not. Null: there is none now. */
export const secretOf = (table: Table, { open }: Pick<Rules, "open"> = RULES): number | null =>
  table.phase === "turn" && !open ? (table.dealer[1] ?? null) : null;
