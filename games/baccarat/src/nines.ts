/**
 * Nine cards. Everybody has the same card in their hand, looks at its edges, and lays it in their own square. When all
 * have chosen, it falls open in every square at once. After nine cards the bank opens one hand, and every row and column
 * of yours that is higher wins. Pure.
 */
import {
  afterEdges,
  bestCell,
  CELLS,
  digit,
  kindOf,
  LINES,
  takesThird,
  winsOf,
} from "@games/cards/baccarat";
import { GameError } from "@games/game";
import {
  type Action,
  allDone,
  bends,
  deals,
  facesOf,
  friendsOf,
  GONE,
  guestAt,
  hidden,
  isAwake,
  isHere,
  mean,
  misses,
  pays,
  peekAt,
  type Rules,
  type State,
  seatsOf,
  squareOf,
  type Turn,
  tells,
} from "./state";

/** Dollars for a line, and for all six of them. */
export const [LINE, ALL] = [10, 120] as const;
/** In the last square everything pays so many times as much. */
export const LAST = 2;
/** What so many lines bring. */
export const linePays = (wins: number, last: boolean): number =>
  (wins === LINES.length ? ALL : wins * LINE) * (last ? LAST : 1);
export const isLast = ({ config, round }: Pick<State, "config" | "round">): boolean =>
  config.end === "count" && round >= config.squares;

/** The next card, for everybody. The computer players know at once where they want it. */
function gives(turn: Turn): void {
  const { state, now } = turn;
  const { nines } = state;
  const card = deals(turn);
  nines.card = card;
  nines.n++;
  nines.places = state.chairs.map((_, s) => {
    const guest = guestAt(state, s);
    return guest ? places(turn, s, guest.slips) : null;
  });
  state.phase = "lay";
  state.step++;
  state.ready = nines.places.map((at) => at !== null);
  // Nobody is there: the table lays for them.
  state.deadline = friendsOf(state).length === 0 ? now + GONE : null;
}
/** A good place for the card in the hand, by its edges. */
function places({ state, random }: Turn, seat: number, slips: number): number {
  const { squares, card } = state.nines;
  const may = afterEdges(kindOf(card?.card ?? 0), 3);
  return bestCell(squareOf(squares[seat] ?? []), may, slips, () => random.next());
}
/** All have chosen: it falls open in every square. */
function lays(turn: Turn): void {
  const { nines } = turn.state;
  const { card } = nines;
  if (!card) return;
  for (const [seat, square] of nines.squares.entries()) {
    square[nines.places[seat] ?? places(turn, seat, 0)] = card;
  }
  nines.card = null;
  if (nines.n < CELLS) gives(turn);
  else nextOfBank(turn, true);
}
/** The bank opens its cards one by one, and takes a third by the same rule as always. */
function nextOfBank(turn: Turn, first = false): void {
  const { state } = turn;
  const { bank, opened } = state.nines;
  if (opened === bank.length && bank.length === 2 && takesThird(digit(facesOf(bank)))) {
    bank.push(deals(turn));
  }
  const next = bank[opened];
  // One of you bends them for everybody: every round another.
  const friends = friendsOf(state).filter((s) => isAwake(state, s));
  const turner = friends[(state.round - 1) % Math.max(1, friends.length)] ?? null;
  if (next) {
    bends(turn, next, turner, first);
    return;
  }
  const total = digit(facesOf(bank));
  const last = isLast(state);
  state.nines.wins = state.nines.squares.map((square) => winsOf(squareOf(square), total));
  state.gains = state.nines.wins.map((wins) => linePays(wins, last));
  for (const seat of seatsOf(state)) pays(state, seat, state.gains[seat] ?? 0);
  tells(turn);
}

export const nines: Rules = {
  most: ({ config }) => config.squares,
  begins(turn) {
    const { state } = turn;
    state.nines = {
      squares: state.chairs.map(() => mean(CELLS, () => null)),
      ...{ card: null, n: 0, places: [], bank: [deals(turn), deals(turn)], opened: 0 },
      wins: state.chairs.map(() => 0),
    };
    gives(turn);
  },
  opened(turn) {
    turn.state.nines.opened++;
    nextOfBank(turn);
  },
  acts(turn, seat, action: Action) {
    const { state } = turn;
    if (action.type !== "lay") return false;
    if (state.phase !== "lay" || action.step !== state.step) {
      throw new GameError("That card lies there already");
    }
    const free = Number.isInteger(action.cell) && state.nines.squares[seat]?.[action.cell] === null;
    if (!free) throw new GameError("There is a card in that place");
    state.nines.places[seat] = action.cell;
    state.ready[seat] = true;
    isHere(state, seat);
    if (allDone(turn, friendsOf(state))) lays(turn);
    return true;
  },
  late(turn) {
    const { state } = turn;
    misses(
      state,
      friendsOf(state).filter((s) => !state.ready[s]),
    );
    lays(turn);
  },
  hides({ nines: own, config, phase, bend }, seat) {
    const { card, bank, opened, places: all } = own;
    const whole = config.look === "whole";
    const next = bank[opened];
    return {
      nines: {
        ...own,
        card: card && (whole ? card : hidden(card)),
        // Where the others want it is nobody's business yet.
        places: all.map((at, s) => (s === seat ? at : null)),
        bank: bank.map((one, k) => (k < opened ? one : hidden(one))),
      },
      peek: phase === "bend" && bend && next ? peekAt(next, bend.edges) : card && peekAt(card, 3),
    };
  },
};
