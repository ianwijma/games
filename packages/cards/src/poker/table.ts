/**
 * The rules of fast poker: the cards and hands of Hold'em, but everybody chooses at the same moment,
 * under a cup. When all of them did, all cups go up at once. Plain JSON and pure functions.
 *
 * Everybody puts in one step before the cards. Then two cards, choose, three on the table, choose, the
 * last two, choose, and show. A choice costs one, two and four steps, and once in each somebody can
 * double it: then the others follow or go. So a hand costs at most fifteen steps.
 *
 * Whoever has less than a choice costs puts in all they have, stays until the end, and wins from each
 * of the others at most what they put in themselves.
 *
 * It knows no clock and no wallet. The game that uses it says when time is up (`finishPoker`) and how
 * much somebody has (`most`), and takes and gives the money that these functions name.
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
  /** All they have lies in the pot, so nobody asks them any more. */
  all: boolean;
  cards: number[];
  /** What they chose. Null: they still think, or nobody asks them now. */
  choice: PokerChoice | null;
  /** The chips under their cup, and whether that is all they have. */
  under: { much: number; all: boolean } | null;
  /** They have to choose now, and so there is a cup of theirs. */
  asked: boolean;
  /** They doubled, the last time that the cups went up. */
  doubled: boolean;
  /** What they put in this hand, as far as everybody has seen it. */
  put: number;
  /** What they win, with their own chips in it. */
  got: number;
  /** What nobody could answer. That is not won, it just comes back. */
  back: number;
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
  /**
   * There was nothing left to choose when so many cards lay on the table: all but one were all in. Then
   * the cards of everybody open first, and the rest of the table comes after that.
   */
  ran: number | null;
  /** What those put in who got up in this hand. */
  gone: number[];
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
  ...{ board: [], ran: null, gone: [], deck: [], seats: [] },
});

const fresh = (seat: number): PokerSeat => ({
  ...{ seat, plays: false, out: false, all: false, cards: [], choice: null, under: null },
  ...{ asked: false, doubled: false, put: 0, got: 0, back: 0, open: false },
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
  const under = own.under?.much ?? 0;
  table.pot += under;
  if (own.plays) table.gone.push(own.put + under);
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

const ENDLESS = () => Number.POSITIVE_INFINITY;

/**
 * Two cards for each of `who`, with a step in the pot from all of them. Gives what that costs each, or
 * null when it is not possible now. `unit`: what a step is worth. `most`: what somebody has.
 */
export function dealPoker(
  table: PokerTable,
  who: readonly number[],
  unit: number,
  dice: Dice,
  most: (seat: number) => number = ENDLESS,
): { seat: number; much: number }[] | null {
  const playing = table.seats.filter((s) => who.includes(s.seat) && most(s.seat) > 0);
  if (table.phase === "choose" || table.phase === "follow" || playing.length < 2) return null;
  if (!(unit > 0) || !Number.isInteger(unit)) return null;
  for (const own of table.seats) Object.assign(own, fresh(own.seat));
  const paid = playing.map((own) => {
    const has = most(own.seat);
    const much = Math.min(ANTE * unit, has);
    Object.assign(own, { plays: true, put: much, all: much === has });
    return { seat: own.seat, much };
  });
  Object.assign(table, { phase: "choose", step: 0, unit, board: [], ran: null, gone: [] });
  table.deck = shuffled(dice);
  table.hand++;
  table.pot = table.left + paid.reduce((sum, { much }) => sum + much, 0);
  table.left = 0;
  // One each, twice, as at a real table and as a page shows it.
  for (let k = 0; k < 2; k++) for (const own of playing) own.cards.push(table.deck.pop() as number);
  asks(table);
  return paid;
}

const TIMES: Record<PokerChoice, number> = { out: 0, stay: 1, double: 2 };
const costs = ({ step, unit }: Pick<PokerTable, "step" | "unit">, choice: PokerChoice): number =>
  (STEPS[step] ?? 1) * unit * TIMES[choice];

/**
 * Can they choose this now? Then what it costs them, or else null. `most`: what they have. With less
 * than it costs it is all of that.
 */
export function priceOf(
  table: Pick<PokerTable, "phase" | "step" | "unit"> & { seats: readonly PokerSeat[] },
  seat: number,
  choice: PokerChoice,
  most = Number.POSITIVE_INFINITY,
): number | null {
  const own = pokerSeat(table, seat);
  if (!own?.asked || own.choice !== null) return null;
  // Once in every step somebody can double. And only who has more than it costs to stay.
  if (choice === "double" && (table.phase !== "choose" || most <= costs(table, "stay")))
    return null;
  return Math.min(costs(table, choice), most);
}

/**
 * They put this under their cup. Gives what it costs them, or null when that is not possible now. When
 * it was the last one, all cups go up.
 */
export function pick(
  table: PokerTable,
  seat: number,
  choice: PokerChoice,
  most = Number.POSITIVE_INFINITY,
): number | null {
  const much = priceOf(table, seat, choice, most);
  if (much === null) return null;
  const own = pokerSeat(table, seat) as PokerSeat;
  own.choice = choice;
  own.under = { much, all: choice !== "out" && much === most };
  open(table);
  return much;
}

/** Time is up: whoever said nothing is out. */
export function finishPoker(table: PokerTable): void {
  for (const own of table.seats) {
    if (!own.asked || own.choice !== null) continue;
    own.choice = "out";
    own.under = { much: 0, all: false };
  }
  open(table);
}

/** Everybody who can still choose does. When there is nobody to choose against, the rest just comes. */
function asks(table: PokerTable): void {
  const can = alive(table).filter((s) => !s.all);
  if (can.length > 1) {
    for (const own of can) own.asked = true;
    return;
  }
  table.ran = table.board.length;
  lay(table, 5);
  end(table);
}
const lay = (table: PokerTable, many: number) => {
  while (table.board.length < many) table.board.push(table.deck.pop() as number);
};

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
  const stayed: PokerSeat[] = [];
  let doubled = false;
  for (const own of asked) {
    const { much, all } = own.under ?? { much: 0, all: false };
    own.put += much;
    table.pot += much;
    own.out = own.choice === "out";
    own.all = all;
    if (own.choice === "double") own.doubled = doubled = true;
    if (own.choice === "stay" && !all) stayed.push(own);
    Object.assign(own, { choice: null, under: null, asked: false });
  }
  if (table.phase === "choose" && doubled && stayed.length > 0) {
    table.phase = "follow";
    for (const own of stayed) own.asked = true;
    return;
  }
  if (alive(table).length < 2 || table.step === STEPS.length - 1) {
    end(table);
    return;
  }
  const can = alive(table).filter((s) => !s.all).length;
  if (can > 1) {
    table.step++;
    table.phase = "choose";
    lay(table, BOARD[table.step] as number);
  }
  asks(table);
}

/** Who has the best hand gets it. When all of them went, it stays there for the next hand. */
function end(table: PokerTable): void {
  for (const own of table.seats) own.asked = false;
  table.phase = "show";
  const still = alive(table);
  const [only] = still;
  if (!only) {
    table.left = table.pot;
    return;
  }
  if (still.length === 1) {
    only.got = table.pot;
    return;
  }
  for (const own of still) own.open = true;
  returns(table, still);
  shares(table, still);
}

/** Chips that nobody put anything against were never in the game. */
function returns(table: PokerTable, still: readonly PokerSeat[]): void {
  const top = still.reduce((a, b) => (b.put > a.put ? b : a));
  const others = table.seats.filter((s) => s !== top && s.plays).map((s) => s.put);
  const most = Math.max(0, ...others, ...table.gone);
  if (top.put <= most) return;
  top.back = top.put - most;
  top.put = most;
  table.pot -= top.back;
}

/** From every other one somebody wins at most what they put in themselves. The rest is for the next best. */
function shares(table: PokerTable, still: readonly PokerSeat[]): void {
  const puts = [...table.seats.filter((s) => s.plays).map((s) => s.put), ...table.gone];
  const score = new Map(still.map((s) => [s, handWorth([...s.cards, ...table.board]).score]));
  const levels = [...new Set(still.map((s) => s.put))].sort((a, b) => a - b);
  // What was left of the last hand is for the best of all.
  let layer = table.pot - puts.reduce((a, b) => a + b, 0);
  let from = 0;
  for (const [k, level] of levels.entries()) {
    const to = k === levels.length - 1 ? Number.POSITIVE_INFINITY : level;
    for (const put of puts) layer += Math.min(put, to) - Math.min(put, from);
    const may = still.filter((s) => s.put >= level);
    const best = Math.max(...may.map((s) => score.get(s) as number));
    const winners = may.filter((s) => score.get(s) === best);
    const each = Math.floor(layer / winners.length);
    // A chip that cannot be shared goes to the first of them.
    for (const [n, own] of winners.entries()) {
      own.got += each + (n === 0 ? layer - each * winners.length : 0);
    }
    [layer, from] = [0, level];
  }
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
  Object.assign(table, { phase: "rest", step: 0, pot: table.left, board: [], ran: null });
  Object.assign(table, { gone: [], deck: [] });
}

/**
 * What may leave this device for `viewer`, or for somebody who only looks: null. Not the deck, no card
 * of somebody else that does not lie open, and of a choice only that it was made.
 */
export function pokerView(table: PokerTable, viewer: number | null): PokerView {
  const { hand, phase, step, unit, pot, left, board, ran, gone, seats } = table;
  return {
    ...{ hand, phase, step, unit, pot, left, ran, board: [...board], gone: [...gone] },
    seats: seats.map((own) => {
      const mine = own.seat === viewer;
      return {
        ...own,
        cards: own.cards.map((c) => (mine || own.open ? c : HIDDEN)),
        choice: mine ? own.choice : null,
        under: mine && own.under ? { ...own.under } : null,
        chose: own.choice !== null,
      };
    }),
  };
}

/** All chips on the table, with what is under the cups. For who checks that none come or go. */
export const chipsOn = (table: PokerTable): number =>
  table.phase === "show"
    ? table.left
    : table.pot + table.seats.reduce((sum, own) => sum + (own.under?.much ?? 0), 0);
