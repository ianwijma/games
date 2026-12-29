/**
 * An evening of blackjack: you and your friends against one dealer after the other. Win all chips in
 * the tray of a dealer together, and the next one sits down. When all of you are empty it is over.
 *
 * The rules of the cards are in `@games/cards`. Here is what goes around them: who has how many chips,
 * the bank, the clock, and who sits there without doing anything.
 */
import {
  bet,
  type Choice,
  choose,
  clear,
  costOf,
  deal,
  finish,
  gotOf,
  handOf,
  openTable,
  putOf,
  type Rules,
  type Seat,
  seatOf,
  sit,
  type Table,
  type TableView,
  undo,
  viewOf,
} from "@games/cards";
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import { type Config, DEFAULTS, readConfig, rulesFor } from "./config";
import { DEALERS, type Dealer, LEAST } from "./dealers";

export { type Config, DEFAULTS } from "./config";
export { DEALERS, type Dealer, LEAST } from "./dealers";

/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;

/**
 * - play: bets and cards. broke: the tray is empty, and the next dealer can sit down.
 * - over: all of you are empty, or the last dealer is.
 */
export type Stage = "play" | "broke" | "over";

/** Chips that went from one to the other, for a page to show. */
export interface Gift {
  from: PlayerId;
  to: PlayerId;
  much: number;
  /** Counts up, so two that are alike are two. */
  n: number;
}
/** The best that somebody took home from one round. */
export interface Best {
  player: PlayerId;
  much: number;
}

export interface State {
  /** What was chosen in the lobby. */
  config: Config;
  /** Their place in the list is their seat. */
  players: PlayerId[];
  table: Table;
  /** What everybody has, without what lies on the table. */
  purses: number[];
  /** Which dealer sits there now. */
  dealer: number;
  /** What is left in the tray. */
  tray: number;
  stage: Stage;
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
  gift: Gift | null;
  best: Best | null;
  /** Rounds in the whole evening. */
  rounds: number;
}

export type Action =
  /** So many chips lie in front of you now, in all. 0 takes them back. */
  | { type: "stake"; much: number }
  /** The same, and you are ready for the cards. */
  | { type: "deal"; much: number }
  | { type: "choose"; choice: Choice }
  | { type: "give"; to: PlayerId }
  /** The next dealer may sit down. */
  | { type: "next" };

export interface View extends Omit<State, "table" | "missed"> {
  table: TableView;
  /** How many chips a dealer begins with, at a table with so many. */
  bank: number;
  /** Nobody waits for them. */
  away: boolean[];
}

/** What a state and a view both have, and what says how it goes at this table. */
type Setting = Pick<State, "config" | "dealer" | "players">;

export const dealerOf = ({ dealer }: Pick<State, "dealer">): Dealer => DEALERS[dealer] as Dealer;
/** The rules with the dealer who sits there now. */
export const rulesOf = ({ config, dealer, players }: Setting): Rules =>
  rulesFor(config, dealer, players.length);
/** The chips that a dealer sits down with. Default: the one who sits there now. */
export const bankOf = ({ config, dealer, players }: Setting, which = dealer): number =>
  dealerOf({ dealer: which }).bank[config.level] * players.length;

/** The most that somebody can put on a hand now. */
export function mostOf(
  state: Pick<State, "config" | "dealer" | "purses">,
  seat: number,
  lies: number,
): number {
  const { config, purses } = state;
  return Math.min(dealerOf(state).most[config.level], (purses[seat] ?? 0) + lies);
}
/** What one tap gives to a friend: a third of what you have, in whole chips. */
export const giftOf = (purse: number): number =>
  purse < 2 * LEAST ? 0 : Math.max(LEAST, Math.floor(purse / 3 / LEAST) * LEAST);

/** Nothing left, and nothing on the table that can still win. */
export function isEmpty(
  { purses, table }: { purses: readonly number[]; table: Pick<TableView, "seats" | "phase"> },
  seat: number,
): boolean {
  const own = seatOf(table, seat);
  const plays = table.phase !== "paid" && own !== null && (own.bet > 0 || own.hands.length > 0);
  return (purses[seat] ?? 0) <= 0 && !plays;
}

const isAway = (state: Pick<State, "missed">, seat: number) =>
  (state.missed[seat] ?? 0) >= PATIENCE;
/** Somebody who has something to bet with, and who is there. */
const joins = (state: State, own: Seat) =>
  own.bet > 0 || ((state.purses[own.seat] ?? 0) > 0 && !isAway(state, own.seat));

function openFor(state: State, random: Random): Table {
  const table = openTable(rulesOf(state), random);
  for (const seat of state.players.keys()) sit(table, seat);
  return table;
}

/** Chips on the table, or back. Throws when that is not possible. */
function stake(state: State, seat: number, much: number): void {
  const { table, purses } = state;
  const own = seatOf(table, seat) as Seat;
  if (table.phase !== "bet") throw new GameError("The cards are on the table already");
  const most = mostOf(state, seat, own.bet);
  if (!Number.isInteger(much) || much < 0) throw new GameError("That is not a bet");
  if (much > most) throw new GameError(`At most ${most} on one hand`);
  if (much > 0 && much < Math.min(LEAST, most)) throw new GameError(`At least ${LEAST}`);
  purses[seat] = (purses[seat] ?? 0) + undo(table, seat) - much;
  bet(table, seat, much);
}

/** The cards come as soon as everybody is ready who can be. */
function dealWhenReady(state: State, random: Random, late = false): void {
  const { table } = state;
  const all = table.seats.filter((own) => joins(state, own));
  if (!late && !all.every((own) => own.ready)) return;
  if (deal(table, rulesOf(state), random)) {
    state.rounds++;
    settle(state);
  }
}

/** The dealer has played: the chips go where they belong. */
function settle(state: State): void {
  const { table, purses } = state;
  if (table.phase !== "paid") return;
  for (const own of table.seats) {
    const [got, put] = [gotOf(own), putOf(own)];
    purses[own.seat] = (purses[own.seat] ?? 0) + got;
    state.tray += put - got;
    const won = got - put;
    if (won > (state.best?.much ?? 0)) {
      state.best = { player: state.players[own.seat] as PlayerId, much: won };
    }
  }
  // Whoever wins more than there is gets it all the same: that is how a bank breaks.
  state.tray = Math.max(0, state.tray);
  if (state.tray === 0) state.stage = state.dealer === DEALERS.length - 1 ? "over" : "broke";
  else if (purses.every((much) => much <= 0)) state.stage = "over";
}

/** The clock only runs when somebody waits for somebody else, and when the table wants one. */
function clock(state: State, now: number, again: boolean): void {
  const { table, stage, config } = state;
  const bets = table.phase === "bet";
  const all = bets
    ? table.seats.filter((own) => joins(state, own))
    : table.seats.filter((own) => own.hands.length > 0);
  const done = all.filter((own) => (bets ? own.ready : handOf(own) === null)).length;
  const waits = stage === "play" && table.phase !== "paid" && done > 0 && done < all.length;
  if (!waits || config.wait === 0) state.deadline = null;
  else if (state.deadline === null || again) state.deadline = now + config.wait * 1000;
}

export const game = defineGame<State, Action, View, Config>({
  id: "blackjack",
  version: 2,
  minPlayers: 1,
  maxPlayers: 5,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, config, random }) {
    const state: State = {
      ...{ config: { ...config }, players: [...players], table: null as unknown as Table },
      ...{ dealer: config.first, tray: 0 },
      ...{ purses: players.map(() => config.chips), missed: players.map(() => 0) },
      ...{ stage: "play", deadline: null, gift: null, best: null, rounds: 0 },
    };
    state.table = openFor(state, random);
    state.tray = bankOf(state);
    return state;
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.players.indexOf(actor);
    if (seat < 0) throw new GameError("You do not sit at this table");
    const { table, purses } = state;
    const rules = rulesOf(state);
    if (state.stage === "over") throw new GameError("The evening is over");
    // Two friends tap at the same moment: the second one asks for what is there already.
    if (action.type === "next" && state.stage === "play") return;
    if (action.type === "next") {
      state.dealer++;
      state.table = openFor(state, random);
      state.table.round = table.round;
      for (const own of table.seats) {
        const fresh = seatOf(state.table, own.seat);
        if (fresh) fresh.last = own.last;
      }
      state.tray = bankOf(state);
      state.stage = "play";
    } else if (action.type === "give") {
      const to = state.players.indexOf(action.to);
      const much = giftOf(purses[seat] ?? 0);
      if (!state.config.gifts) throw new GameError("Nobody gives chips away at this table");
      if (to < 0 || to === seat) throw new GameError("Nobody sits there");
      if (!isEmpty(state, to)) throw new GameError("They still have chips");
      if (much === 0) throw new GameError("You do not have enough yourself");
      purses[seat] = (purses[seat] ?? 0) - much;
      purses[to] = much;
      state.gift = { from: actor, to: action.to, much, n: (state.gift?.n ?? 0) + 1 };
    } else if (state.stage === "broke") {
      throw new GameError("First the next dealer sits down");
    } else if (action.type === "stake" || action.type === "deal") {
      if (table.phase === "paid") clear(table);
      stake(state, seat, action.much);
      if (action.type === "deal") {
        if (action.much === 0) throw new GameError("Put some chips down first");
        (seatOf(table, seat) as Seat).ready = true;
        dealWhenReady(state, random);
      }
    } else if (action.type === "choose") {
      const cost = costOf(table, rules, seat, action.choice);
      if (cost === null) throw new GameError("That is not possible now");
      if (cost > (purses[seat] ?? 0)) throw new GameError("You do not have enough chips for that");
      purses[seat] = (purses[seat] ?? 0) - cost;
      choose(table, rules, seat, action.choice, random);
      settle(state);
    } else throw new GameError("That is not something you can do here");
    state.missed[seat] = 0;
    clock(state, now, action.type === "choose");
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    const { table } = state;
    state.deadline = null;
    const late = (own: Seat) => {
      state.missed[own.seat] = (state.missed[own.seat] ?? 0) + 1;
    };
    if (table.phase === "bet") {
      for (const own of table.seats) if (joins(state, own) && own.bet === 0) late(own);
      // Whose chips lie there plays, also when they did not say that they are ready.
      dealWhenReady(state, random, true);
    } else if (table.phase === "turn") {
      for (const own of table.seats) if (handOf(own)) late(own);
      finish(table, rulesOf(state), random);
      settle(state);
    }
    clock(state, now, true);
  },

  isOver: (state) => state.stage === "over",

  view({ table, missed, ...state }) {
    return {
      ...state,
      table: viewOf(table, rulesOf(state)),
      bank: bankOf(state),
      away: missed.map((_, seat) => isAway({ missed }, seat)),
    };
  },
});
