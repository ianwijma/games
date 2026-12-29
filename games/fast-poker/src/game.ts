/**
 * An evening of fast poker: you against your friends, and against computer players on the chairs that are
 * left. The rules of a hand are in `@games/cards/poker`. Here is what goes around them: who has how many
 * chips, when the stakes go up, how the evening is won, the clock, and who sits there and does nothing.
 *
 * Hidden cards and hidden choices are the game. Everything that says something about them stays in
 * `State`, and `view` leaves it out: also what is written down about the hand that is going on.
 */
import {
  alive,
  clearPoker,
  dealPoker,
  finishPoker,
  guestPicks,
  openPoker,
  type PokerChoice,
  type PokerTable,
  type PokerView,
  pick,
  pokerSeat,
  pokerView,
  priceOf,
  showCards,
  sitDown,
} from "@games/cards/poker";
import { defineGame, GameError, type PlayerId, type Random } from "@games/game";
import { type Config, DEFAULTS, emptyIn, guestsFor, readConfig, STEP, stepIn } from "./config";
import { guestsOf, habitsOf } from "./crews";
import { freshNotes, freshTally, type Notes, type Tally, tallies, writes } from "./notes";

export { type Config, DEFAULTS, stepIn } from "./config";
export { CAST, CREWS } from "./crews";

/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** The bank lends to who has less than so many steps: with that you do not get past the second choice. */
const POOR = 5;

/** Somebody at the table: a friend, or who of the computer players it is (`CAST`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };
/** Chips that went from one to the other, for a page to show. */
export interface Gift {
  from: number;
  to: number;
  much: number;
  /** Counts up, so two that are alike are two. */
  n: number;
}

export interface State {
  /** Another number every evening, so a page knows whether it has written this one down already. */
  id: number;
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  table: PokerTable;
  /** What everybody has, without what lies on the table. */
  purses: number[];
  /** What the bank lent them. */
  owes: number[];
  /** They are ready for the next hand. */
  ready: boolean[];
  /** The hand in which they lost their last chips, for who does not get new ones. */
  left: (number | null)[];
  /** The last hand of which everybody has their chips. */
  paid: number;
  stage: "play" | "over";
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
  gift: Gift | null;
  notes: Notes[];
  /** What they did in the hand that is going on. */
  tally: Tally[];
}

export type Action =
  /** Under your cup. `turn`: which choice this is the answer to (`turnOf`), so a late tap does nothing. */
  | { type: "pick"; choice: PokerChoice; turn: number }
  /** You are ready for the next hand. */
  | { type: "next" }
  /** After a hand: everybody may see what you had. */
  | { type: "show" }
  /** To a friend without chips. `to`: their seat. */
  | { type: "give"; to: number }
  /** An evening without an end is over now. */
  | { type: "stop" };

export interface View extends Omit<State, "table" | "missed" | "tally" | "paid"> {
  table: PokerView;
  /** What a step costs in the next hand. */
  next: number;
  /** Nobody waits for them. */
  away: boolean[];
}

/** Which choice is asked now: another number for every one of an evening. */
export const turnOf = ({ hand, step, phase }: Pick<PokerTable, "hand" | "step" | "phase">) =>
  hand * 10 + step * 2 + (phase === "follow" ? 1 : 0);

/** What somebody has won or lost by now, without what they owe. */
export const netOf = (
  { purses, owes, config }: Pick<State, "purses" | "owes" | "config">,
  seat: number,
): number => (purses[seat] ?? 0) - (owes[seat] ?? 0) - config.chips;

/** The best first. Who lost their last chips later stands above who lost them earlier. */
export function standing(state: Pick<State, "purses" | "owes" | "config" | "left">): number[] {
  const { purses, left } = state;
  const late = (seat: number) => left[seat] ?? Number.POSITIVE_INFINITY;
  return [...purses.keys()].sort(
    (a, b) => netOf(state, b) - netOf(state, a) || late(b) - late(a) || a - b,
  );
}

/** What one tap gives to a friend: a third of what you have, in whole chips. */
export const giftOf = (purse: number): number =>
  purse < 2 * STEP ? 0 : Math.max(STEP, Math.floor(purse / 3 / STEP) * STEP);

/** Nobody is in the middle of a hand. */
export const isRest = ({ table }: { table: Pick<PokerTable, "phase"> }): boolean =>
  table.phase === "rest" || table.phase === "show";

/** They have no chips, and there are none of theirs on the table. */
export const isEmpty = (
  state: { purses: readonly number[]; table: Pick<PokerTable, "phase"> },
  seat: number,
): boolean => isRest(state) && (state.purses[seat] ?? 0) <= 0;

const isAway = ({ missed }: Pick<State, "missed">, seat: number) => (missed[seat] ?? 0) >= PATIENCE;
const isFriend = ({ chairs }: Pick<State, "chairs">, seat: number) =>
  chairs[seat]?.player !== null && chairs[seat] !== undefined;
const seatsOf = ({ chairs }: Pick<State, "chairs">) => [...chairs.keys()];

/** Who gets cards in the next hand. */
const joins = (state: State, seat: number): boolean =>
  !isAway(state, seat) && ((state.purses[seat] ?? 0) > 0 || emptyIn(state.config) === "lend");
/** Whose "ready" everybody waits for. */
const waitsFor = (state: State): number[] =>
  seatsOf(state).filter((s) => isFriend(state, s) && joins(state, s));

/** New chips of the bank, where that is how it goes. Not in a knock-out: there you are out. */
function lends(state: State, unit: number): void {
  const { config, purses, owes } = state;
  if (emptyIn(config) !== "lend") return;
  for (const seat of seatsOf(state)) {
    if (!joins(state, seat) || (purses[seat] ?? 0) >= POOR * unit) continue;
    purses[seat] = (purses[seat] ?? 0) + config.chips;
    owes[seat] = (owes[seat] ?? 0) + config.chips;
  }
}

function dealsNow(state: State, random: Random): void {
  const { table, purses } = state;
  const unit = stepIn(state.config, table.hand + 1);
  lends(state, unit);
  const who = seatsOf(state).filter((s) => joins(state, s));
  clearPoker(table);
  const paid = dealPoker(table, who, unit, random, (seat) => purses[seat] ?? 0);
  if (paid === null) return;
  for (const { seat, much } of paid) purses[seat] = (purses[seat] ?? 0) - much;
  state.ready = state.ready.map(() => false);
  state.tally = state.tally.map(freshTally);
}

/** Puts something under the cup of somebody, and writes down what it was. */
function chooses(state: State, seat: number, choice: PokerChoice, random: Random): boolean {
  const { table, purses, tally } = state;
  const has = purses[seat] ?? 0;
  if (priceOf(table, seat, choice, has) === null) return false;
  tallies(table, seat, choice, tally[seat] as Tally, random);
  purses[seat] = has - (pick(table, seat, choice, has) ?? 0);
  return true;
}

/** The computer players choose at once, and for who is away it is out. Then the hand may go on again. */
function others(state: State, random: Random): void {
  const { table, chairs, config } = state;
  for (;;) {
    const next = table.seats.find(
      (s) => s.asked && s.choice === null && (!isFriend(state, s.seat) || isAway(state, s.seat)),
    );
    if (!next) return;
    const { seat } = next;
    const guest = chairs[seat]?.guest ?? null;
    const choice =
      guest === null
        ? "out"
        : guestPicks(pokerView(table, seat), seat, habitsOf(config.crew, guest), random);
    // With too little to double they stay.
    if (!chooses(state, seat, choice, random)) chooses(state, seat, "stay", random);
  }
}

/** A hand is over: the chips go where they belong, once, and maybe that was the evening. */
function settles(state: State): void {
  const { table, purses, config, notes, tally, left } = state;
  if (table.phase !== "show" || state.paid === table.hand) return;
  state.paid = table.hand;
  for (const { seat, got, back } of table.seats) {
    purses[seat] = (purses[seat] ?? 0) + got + back;
  }
  for (const seat of seatsOf(state)) {
    writes(table, seat, notes[seat] as Notes, tally[seat] as Tally, netOf(state, seat));
    if ((purses[seat] ?? 0) <= 0) left[seat] ??= table.hand;
  }
  const lend = emptyIn(config) === "lend";
  const rich = seatsOf(state).filter((s) => (purses[s] ?? 0) > 0);
  const friends = rich.filter((s) => isFriend(state, s));
  const most = Math.max(...seatsOf(state).map((s) => netOf(state, s) + config.chips));
  const over =
    (config.win === "hands" && table.hand >= config.hands) ||
    (config.win === "chips" && most >= config.goal * config.chips) ||
    // Without new chips it is over with one left, or when only the computer still plays. But a friend
    // may give some first.
    (!lend && friends.length === 0) ||
    (emptyIn(config) === "out" && rich.length < 2);
  if (over) state.stage = "over";
}

/** The clock only runs when somebody waits for somebody else. */
function clocks(state: State, now: number, before: string): void {
  const { table, ready, config, stage } = state;
  const rest = isRest(state);
  const all = rest
    ? waitsFor(state)
    : table.seats.filter((s) => s.asked && isFriend(state, s.seat)).map((s) => s.seat);
  const done = all.filter((s) => (rest ? ready[s] : pokerSeat(table, s)?.choice !== null)).length;
  const waits = stage === "play" && config.wait > 0 && done > 0 && done < all.length;
  if (!waits) state.deadline = null;
  // Another question, and so the time begins again.
  else if (state.deadline === null || before !== question(state)) {
    state.deadline = now + config.wait * 1000;
  }
}
const question = ({ table }: Pick<State, "table">) => `${table.hand}.${table.step}.${table.phase}`;

/** Everything that comes by itself after somebody did something. */
function goesOn(state: State, random: Random, now: number, before: string, late = false): void {
  others(state, random);
  settles(state);
  if (state.stage === "play" && isRest(state)) {
    const all = waitsFor(state);
    const go = all.length > 0 && (late || all.every((s) => state.ready[s]));
    const { hand } = state.table;
    if (go) dealsNow(state, random);
    if (state.table.hand !== hand) {
      others(state, random);
      settles(state);
    }
  }
  clocks(state, now, before);
}

/** Whole notes for the end, and without the secrets until then. */
const openNotes = (notes: Notes, over: boolean): Notes =>
  over ? structuredClone(notes) : { ...structuredClone(notes), secrets: null };

export const game = defineGame<State, Action, View, Config>({
  id: "fast-poker",
  version: 1,
  minPlayers: 1,
  maxPlayers: 8,
  defaultConfig: DEFAULTS,
  validateConfig: readConfig,

  setup({ players, random, config }) {
    // Alone without computer players there is nobody to play against.
    const many = Math.max(guestsFor(config, players.length), players.length < 2 ? 1 : 0);
    const chairs: Chair[] = players.map((player) => ({ player, guest: null }));
    // They sit down in between, so friends do not all sit on one side.
    for (const [k, guest] of guestsOf(config.crew, many).entries()) {
      const at = Math.min(chairs.length, 1 + k * 2);
      chairs.splice(at, 0, { player: null, guest });
    }
    const table = openPoker();
    for (const seat of chairs.keys()) sitDown(table, seat);
    return {
      ...{ id: random.int(2 ** 31), config, chairs, table, paid: 0, stage: "play" },
      ...{ purses: chairs.map(() => config.chips), owes: chairs.map(() => 0) },
      ...{ ready: chairs.map(() => false), left: chairs.map(() => null) },
      ...{ deadline: null, missed: chairs.map(() => 0), gift: null },
      ...{ notes: chairs.map(freshNotes), tally: chairs.map(freshTally) },
    };
  },

  apply(state, action, { actor, random, now }) {
    const seat = state.chairs.findIndex((c) => c.player === actor);
    if (seat < 0) throw new GameError("You do not sit at this table");
    if (state.stage === "over") throw new GameError("The evening is over");
    const { table, purses, config } = state;
    const before = question(state);
    if (action.type === "pick") {
      if (!["out", "stay", "double"].includes(action.choice)) {
        throw new GameError("That is not something you can choose");
      }
      if (action.turn !== turnOf(table)) throw new GameError("That was too late");
      if (!chooses(state, seat, action.choice, random)) {
        throw new GameError("That is not possible now");
      }
    } else if (action.type === "next") {
      if (!isRest(state)) throw new GameError("First this hand");
      state.ready[seat] = true;
    } else if (action.type === "show") {
      if (!showCards(table, seat)) throw new GameError("There is nothing to show");
    } else if (action.type === "give") {
      const { to } = action;
      const much = giftOf(purses[seat] ?? 0);
      if (emptyIn(config) !== "friend") {
        throw new GameError("Nobody gives chips away at this table");
      }
      if (to === seat || !isFriend(state, to)) throw new GameError("No friend sits there");
      if (!isEmpty(state, to)) throw new GameError("They still have chips");
      if (!isRest(state)) throw new GameError("First this hand");
      if (much === 0) throw new GameError("You do not have enough yourself");
      purses[seat] = (purses[seat] ?? 0) - much;
      purses[to] = much;
      state.left[to] = null;
      state.gift = { from: seat, to, much, n: (state.gift?.n ?? 0) + 1 };
    } else if (action.type === "stop") {
      const few = seatsOf(state).filter((s) => (purses[s] ?? 0) > 0).length < 2;
      if (config.win !== "endless" && !few) throw new GameError("This evening ends by itself");
      if (!isRest(state)) throw new GameError("First this hand");
      state.stage = "over";
    } else throw new GameError("That is not something you can do here");
    state.missed[seat] = 0;
    goesOn(state, random, now, before);
  },

  deadline: (state) => state.deadline,
  onDeadline(state, { random, now }) {
    const { table, missed } = state;
    const before = question(state);
    state.deadline = null;
    const rest = isRest(state);
    if (!rest) {
      for (const s of table.seats) {
        if (!s.asked || s.choice !== null) continue;
        missed[s.seat] = (missed[s.seat] ?? 0) + 1;
        (state.tally[s.seat] as Tally).went = table.board.length;
      }
      finishPoker(table);
    }
    goesOn(state, random, now, before, rest);
  },

  isOver: (state) => state.stage === "over",

  view({ table, missed, tally, paid, notes, purses, ...state }, viewer) {
    const seat = viewer === null ? -1 : state.chairs.findIndex((c) => c.player === viewer);
    return {
      ...state,
      table: pokerView(table, seat < 0 ? null : seat),
      // What lies under the cup of somebody else still looks like theirs, or this tells what they chose.
      purses: purses.map((has, k) =>
        k === seat ? has : has + (pokerSeat(table, k)?.under?.much ?? 0),
      ),
      notes: notes.map((each) => openNotes(each, state.stage === "over")),
      next: stepIn(state.config, table.hand + 1),
      away: missed.map((_, k) => isAway({ missed }, k)),
    };
  },
});

/** Friends and computer players who can still win this hand. For who writes about it. */
export const stillIn = (view: View): number[] => alive(view.table).map((s) => s.seat);
