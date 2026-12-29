/**
 * The rules of fast poker: the cards and hands of Hold'em, but everybody chooses at the same moment,
 * under a cup. When all of them did, all cups go up at once. Plain JSON and pure functions.
 *
 * Everybody puts in one step before the cards. Then two cards, choose, three on the table, choose, the
 * last two, choose, and show. A choice costs one, two and four steps, and once in each somebody can
 * double it: then the others follow or go. So a hand costs at most fifteen steps, nobody is ever all
 * in, and there is one pot.
 *
 * It knows no clock and no wallet. The game that uses it says when time is up (`finish`), and takes and
 * gives the money that these functions name.
 */
import { type Dice, HIDDEN } from "../cards";
import { handWorth } from "./ranks";

/** What the three choices cost, in steps. */
export const STEPS = [1, 2, 4] as const;
/** What everybody puts in before the cards, in steps. */
export const ANTE = 1;
/** What a hand can cost at most, in steps. */
export const DEAREST = ANTE + STEPS.reduce((sum, s) => sum + 2 * s, 0);
/** So many cards lie on the table at the first, second and third choice. */
export const BOARD = [0, 3, 5] as const;

/** `stay` is also what somebody says who follows. */
export type PokerChoice = "out" | "stay" | "double";
/**
 * - rest: there are no cards on the table.
 * - choose: everybody who still plays chooses. follow: somebody doubled, and who stayed follows or goes.
 * - show: it is over, and all is known. A page takes its time to show it.
 */
export type PokerPhase = "rest" | "choose" | "follow" | "show";

export interface PokerSeat {
  seat: number;
  /** They have cards in this hand. */
  plays: boolean;
  out: boolean;
  cards: number[];
  /** What lies under their cup. Null: they still think, or nobody asks them now. */
  choice: PokerChoice | null;
  /** They have to choose now, and so there is a cup of theirs. */
  asked: boolean;
  /** They doubled, the last time that the cups went up. */
  doubled: boolean;
  /** What they put in this hand, as far as everybody has seen it. */
  put: number;
  /** What they get out of it. */
  got: number;
  /** Their cards lie open: at the end of a hand, or because they want to. */
  open: boolean;
}

export interface PokerTable {
  /** Which hand it is. */
  hand: number;
  phase: PokerPhase;
  /** Which of the three choices it is, from 0. */
  step: number;
  /** What one step is worth in this hand, in chips. */
  unit: number;
  /** All that lies in the middle. What is under a cup is not in there yet. */
  pot: number;
  /** What was left of the last hand, because all of them went. */
  left: number;
  board: number[];
  /** What was not dealt yet. The next card is the last one. */
  deck: number[];
  /** In the order in which they sit. */
  seats: PokerSeat[];
}

/** What one person may know. */
export interface PokerSeatView extends PokerSeat {
  /** They have chosen. What, nobody knows but themselves. */
  chose: boolean;
}
export interface PokerView extends Omit<PokerTable, "deck" | "seats"> {
  seats: PokerSeatView[];
}

export const openPoker = (): PokerTable => ({
  ...{ hand: 0, phase: "rest", step: 0, unit: 0, pot: 0, left: 0 },
  ...{ board: [], deck: [], seats: [] },
});

const fresh = (seat: number): PokerSeat => ({
  ...{ seat, plays: false, out: false, cards: [], choice: null, asked: false },
  ...{ doubled: false, put: 0, got: 0, open: false },
});

export const pokerSeat = <S extends PokerSeat>(
  table: { seats: readonly S[] },
  seat: number,
): S | null => table.seats.find((s) => s.seat === seat) ?? null;

/** Those who can still win this hand. */
export const alive = <S extends PokerSeat>(table: { seats: readonly S[] }): S[] =>
  table.seats.filter((s) => s.plays && !s.out);

/** Somebody sits down. They are in from the next hand. */
export function sitDown(table: PokerTable, seat: number): void {
  if (pokerSeat(table, seat)) return;
  table.seats.push(fresh(seat));
  table.seats.sort((a, b) => a.seat - b.seat);
}

/** They get up. What they put in stays there, also what is under their cup. */
export function getUp(table: PokerTable, seat: number): void {
  const own = pokerSeat(table, seat);
  if (!own) return;
  table.pot += lies(table, own);
  table.seats = table.seats.filter((s) => s !== own);
  open(table);
}

function shuffled(dice: Dice): number[] {
  const all = Array.from({ length: 52 }, (_, k) => k);
  for (let k = 51; k > 0; k--) {
    const other = dice.int(k + 1);
    [all[k], all[other]] = [all[other] as number, all[k] as number];
  }
  return all;
}

/**
 * Two cards for each of `who`, with a step in the pot from all of them. Gives what that costs each of
 * them, or null when it is not possible now. `unit`: what a step is worth.
 */
export function dealPoker(
  table: PokerTable,
  who: readonly number[],
  unit: number,
  dice: Dice,
): number | null {
  const playing = table.seats.filter((s) => who.includes(s.seat));
  if (table.phase === "choose" || table.phase === "follow" || playing.length < 2) return null;
  if (!(unit > 0) || !Number.isInteger(unit)) return null;
  const ante = ANTE * unit;
  Object.assign(table, { phase: "choose", step: 0, unit, board: [], deck: shuffled(dice) });
  table.hand++;
  table.pot = table.left + ante * playing.length;
  table.left = 0;
  for (const own of table.seats) Object.assign(own, fresh(own.seat));
  // One each, twice, as at a real table and as a page shows it.
  for (let k = 0; k < 2; k++) for (const own of playing) own.cards.push(table.deck.pop() as number);
  for (const own of playing) Object.assign(own, { plays: true, asked: true, put: ante });
  return ante;
}

const TIMES: Record<PokerChoice, number> = { out: 0, stay: 1, double: 2 };
const costs = ({ step, unit }: Pick<PokerTable, "step" | "unit">, choice: PokerChoice): number =>
  (STEPS[step] ?? 1) * unit * TIMES[choice];
/** What lies under the cup of somebody now. */
const lies = (table: PokerTable, own: PokerSeat): number =>
  own.choice === null ? 0 : costs(table, own.choice);

/** Can they choose this now? Then what it costs them, or else null. */
export function priceOf(
  table: Pick<PokerTable, "phase" | "step" | "unit"> & { seats: readonly PokerSeat[] },
  seat: number,
  choice: PokerChoice,
): number | null {
  const own = pokerSeat(table, seat);
  if (!own?.asked || own.choice !== null) return null;
  // Once in every step somebody can double. Then the others only follow or go.
  if (choice === "double" && table.phase !== "choose") return null;
  return costs(table, choice);
}

/**
 * They put this under their cup. Gives what it costs them, or null when that is not possible now. Ask
 * `priceOf` first whether they have that much. When it was the last one, all cups go up.
 */
export function pick(table: PokerTable, seat: number, choice: PokerChoice): number | null {
  const price = priceOf(table, seat, choice);
  if (price === null) return null;
  (pokerSeat(table, seat) as PokerSeat).choice = choice;
  open(table);
  return price;
}

/** Time is up: whoever said nothing is out. */
export function finishPoker(table: PokerTable): void {
  for (const own of table.seats) if (own.asked) own.choice ??= "out";
  open(table);
}

/** When everybody has chosen, all cups go up, and the hand goes on. */
function open(table: PokerTable): void {
  if (table.phase !== "choose" && table.phase !== "follow") return;
  const asked = table.seats.filter((s) => s.asked);
  // Somebody got up, and there is nobody left to play against.
  if (alive(table).length < 2 && asked.every((s) => s.choice === null)) {
    end(table);
    return;
  }
  if (asked.some((s) => s.choice === null)) return;
  if (table.phase === "choose") for (const own of table.seats) own.doubled = false;
  for (const own of asked) {
    const much = lies(table, own);
    own.put += much;
    table.pot += much;
    own.out = own.choice === "out";
    if (own.choice === "double") own.doubled = true;
  }
  const stayed = asked.filter((s) => s.choice === "stay");
  const doubled = table.phase === "choose" && asked.some((s) => s.choice === "double");
  for (const own of asked) Object.assign(own, { choice: null, asked: false });
  if (doubled && stayed.length > 0) {
    table.phase = "follow";
    for (const own of stayed) own.asked = true;
    return;
  }
  if (alive(table).length < 2 || table.step === STEPS.length - 1) {
    end(table);
    return;
  }
  table.step++;
  table.phase = "choose";
  while (table.board.length < (BOARD[table.step] as number)) {
    table.board.push(table.deck.pop() as number);
  }
  for (const own of alive(table)) own.asked = true;
}

/** Who has the best hand gets it. When all of them went, it stays there for the next hand. */
function end(table: PokerTable): void {
  for (const own of table.seats) own.asked = false;
  table.phase = "show";
  const still = alive(table);
  if (still.length === 0) {
    table.left = table.pot;
    return;
  }
  const scores = still.map((s) => handWorth([...s.cards, ...table.board]).score);
  const best = Math.max(...scores);
  const winners = still.filter((_, k) => scores[k] === best);
  const each = Math.floor(table.pot / winners.length);
  // A chip that cannot be shared goes to the first of them.
  for (const [k, own] of winners.entries()) {
    own.got = each + (k === 0 ? table.pot - each * winners.length : 0);
  }
  if (still.length > 1) for (const own of still) own.open = true;
}

/** After a hand: they show what they had, because they want to. */
export function showCards(table: PokerTable, seat: number): boolean {
  const own = pokerSeat(table, seat);
  if (table.phase !== "show" || !own?.plays || own.open) return false;
  own.open = true;
  return true;
}

/** The cards go away. */
export function clearPoker(table: PokerTable): void {
  if (table.phase !== "show") return;
  for (const own of table.seats) Object.assign(own, fresh(own.seat));
  Object.assign(table, { phase: "rest", step: 0, pot: table.left, board: [], deck: [] });
}

/**
 * What may leave this device for `viewer`, or for somebody who only looks: null. Not the deck, no card
 * of somebody else that does not lie open, and of a choice only that it was made.
 */
export function pokerView(table: PokerTable, viewer: number | null): PokerView {
  const { hand, phase, step, unit, pot, left, board, seats } = table;
  return {
    ...{ hand, phase, step, unit, pot, left, board: [...board] },
    seats: seats.map((own) => {
      const mine = own.seat === viewer;
      return {
        ...own,
        cards: own.cards.map((c) => (mine || own.open ? c : HIDDEN)),
        choice: mine ? own.choice : null,
        chose: own.choice !== null,
      };
    }),
  };
}

/** All chips on the table, with what is under the cups. For who checks that none come or go. */
export const chipsOn = (table: PokerTable): number =>
  table.phase === "show"
    ? table.left
    : table.pot + table.seats.reduce((sum, own) => sum + lies(table, own), 0);
