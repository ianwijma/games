/** What an evening is made of, and what all three ways to play share: seats, the clock, and a card that is bent open. Pure. */
import {
  afterEdges,
  type Edges,
  HIDDEN,
  kindOf,
  LONGSIDE,
  type May,
  SHORT,
  type Square,
  suitOf,
} from "@games/cards/baccarat";
import { GameError, type PlayerId, type Random } from "@games/game";
import { type Config, unitOf } from "./config";
import { CREW, type Guest } from "./crew";

/** After so many times that the clock ran out for somebody, nobody waits for them any more. */
const PATIENCE = 2;
/** Milliseconds: a card that nobody bends opens after so long, and the first one of a hand later, because cards still fly. */
export const [OPENS, DEALT] = [1300, 1900] as const;
/** So long a computer player thinks, and so long the ones who are away. */
export const [THINKS, GONE] = [1700, 700] as const;
/** So long the end of a round stays when somebody still looks at it. */
export const TOLD = 14_000;

/** Somebody at the table: a friend, or who of the computer players it is (`CREW`). */
export type Chair = { player: PlayerId; guest: null } | { player: null; guest: number };
export type Side = 0 | 1;

/** A card that came out of the shoe. `card` is `HIDDEN` for who may not know it. */
export interface Dealt {
  id: number;
  card: number;
}
/** The card that is bent open now, for all to see. */
export interface Bend {
  id: number;
  /** Who has it in their hand. Null: nobody, it just opens. */
  turner: number | null;
  /** What was seen of it. */
  edges: Edges;
}

/** nines: the square of everybody. */
export interface Nines {
  squares: (Dealt | null)[][];
  /** The card that everybody has in their hand, and which one of the nine it is. */
  card: Dealt | null;
  n: number;
  /** Where everybody wants to lay it. Null: they do not know yet. */
  places: (number | null)[];
  bank: Dealt[];
  /** So many cards of the bank lie open. */
  opened: number;
  /** Lines that everybody won. */
  wins: number[];
}
/** What somebody has on a side. */
export interface Bet {
  side: Side;
  much: number;
  /** What came on top of it halfway, and what that wins. */
  more: { much: number; wins: number } | null;
  /** They took so much for it, and only look on now. */
  took: number | null;
}
export interface Squeeze {
  bets: (Bet | null)[];
  /** Player and Bank. */
  hands: [Dealt[], Dealt[]];
  opened: [number, number];
  /** This side opens first, so the last card is for the side that counts the most. */
  first: Side;
  /** Who won, round after round. 2: nobody. */
  road: (Side | 2)[];
}
export type Shout = "on" | "take";
export interface Banked {
  holder: number;
  pot: number;
  /** How often this bank has won, one after the other. */
  wins: number;
  /** What everybody wants to bet against it. Null: they do not know yet. */
  dares: (number | null)[];
  bets: number[];
  /** Alone against all of it. */
  banco: number | null;
  /** Who bet the most plays the hand for all of them. */
  leader: number | null;
  /** The hands: against the bank, and the bank's own. */
  hands: [Dealt[], Dealt[]];
  /** They have looked at their two cards. */
  looked: [boolean, boolean];
  /** Whose choice it is: one more card, or not. */
  asks: Side | null;
  /** Their third card lies open. */
  third: [boolean, boolean];
  /** Everything lies open. */
  shown: boolean;
  /** How it ended for this hand, or for this bank. */
  end: "side" | "bank" | "tie" | "nobody" | "took" | null;
  shouts: (Shout | null)[];
}

export type Phase =
  /** nines: everybody has the same card, and looks for a place. */
  | "lay"
  /** squeeze: money on a side. */
  | "bet"
  /** bank: how much goes in, who bets against it, both look at their cards, one more or not, everything opens, on or stop. */
  | "stake"
  | "dare"
  | "look"
  | "choose"
  | "show"
  | "hold"
  /** A card is bent open for all to see. */
  | "bend"
  /** The round is over. */
  | "told"
  | "over";

export interface State {
  config: Config;
  /** Their place in the list is their seat. */
  chairs: Chair[];
  phase: Phase;
  /** The first one is 1. In `bank` it is whose turn it is to be the bank. */
  round: number;
  /** Goes up with everything that can be known, so a tap that was meant for a moment before does nothing. */
  step: number;
  /** Cards that came out of the shoe. */
  dealt: number;
  bend: Bend | null;
  /** Dollars. */
  money: number[];
  /** What everybody still owes the house. It goes off at the end. */
  loans: number[];
  /** What this round brought. */
  gains: number[];
  /** Who is done with what the phase asks. */
  ready: boolean[];
  deadline: number | null;
  /** How often the clock ran out for somebody, after each other. */
  missed: number[];
  stops: boolean[];
  nines: Nines;
  squeeze: Squeeze;
  bank: Banked;
}

/** What a page may know of the card that is in a hand. */
export interface Peek {
  id: number;
  may: May;
  /** -1: nobody has seen it. */
  suit: number;
}
export interface View extends Omit<State, "missed"> {
  /** Nobody waits for them. */
  away: boolean[];
  peek: Peek | null;
}

/** One step of an evening: everything that the rules need. */
export interface Turn {
  state: State;
  random: Random;
  now: number;
}

export type Action =
  /** nines: this card goes there. */
  | { type: "lay"; step: number; cell: number }
  /** You begin to look at an edge of the card in your hand. It says which card, so a quick thumb is never too late. */
  | { type: "bend"; id: number; edge: typeof SHORT | typeof LONGSIDE }
  | { type: "open"; id: number }
  /** squeeze: all that you have on the table. */
  | { type: "bet"; round: number; side: Side; much: number; ready: boolean }
  | { type: "take"; step: number }
  | { type: "more"; step: number }
  /** bank */
  | { type: "stake"; step: number; much: number }
  | { type: "dare"; step: number; much: number }
  | { type: "looked"; step: number }
  | { type: "choose"; step: number; card: boolean }
  | { type: "hold"; step: number; on: boolean }
  | { type: "shout"; shout: Shout }
  /** Everybody has seen how it ended. */
  | { type: "ready"; round: number }
  | { type: "stop"; stop: boolean };

// ---------------------------------------------------------------- who is there

export const isAway = ({ missed }: Pick<State, "missed">, seat: number): boolean =>
  (missed[seat] ?? 0) >= PATIENCE;
export const guestAt = ({ chairs }: Pick<State, "chairs">, seat: number): Guest | null =>
  CREW[chairs[seat]?.guest ?? -1] ?? null;
export const seatsOf = ({ chairs }: Pick<State, "chairs">): number[] => [...chairs.keys()];
/** Friends who are there. */
export const friendsOf = (state: State): number[] =>
  seatsOf(state).filter((s) => !guestAt(state, s) && !isAway(state, s));
/** Somebody who does it with their own hands. */
export const isThere = (state: State, seat: number | null): boolean =>
  seat !== null && !guestAt(state, seat) && !isAway(state, seat);
/** And who did not let the clock run out the last time: the table does not wait for one hand after the other. */
export const isAwake = (state: State, seat: number | null): boolean =>
  isThere(state, seat) && state.missed[seat as number] === 0;
/** They are there, whatever they do. */
export const isHere = (state: State, seat: number): void => {
  state.missed[seat] = 0;
};
/** The clock ran out for these. */
export function misses(state: State, late: readonly number[]): void {
  for (const seat of late) {
    if (!guestAt(state, seat)) state.missed[seat] = (state.missed[seat] ?? 0) + 1;
  }
}
export const mean = <T>(n: number, of: (k: number) => T): T[] =>
  Array.from({ length: n }, (_, k) => of(k));

// ---------------------------------------------------------------- the clock

/** When this one has to be done. The clock only runs when somebody waits for somebody else. */
export function timeFor({ state, now }: Turn, seat: number): number | null {
  if (guestAt(state, seat)) return now + THINKS;
  if (isAway(state, seat)) return now + GONE;
  return friendsOf(state).length > 1 ? now + state.config.wait * 1000 : null;
}
/** Everybody chooses at the same time. True: all of them are done. Else the clock runs from the first one on. */
export function allDone({ state, now }: Turn, who: readonly number[]): boolean {
  const done = who.filter((s) => state.ready[s]).length;
  if (done === who.length) return true;
  if (done === 0) state.deadline = null;
  else state.deadline ??= now + state.config.wait * 1000;
  return false;
}

// ---------------------------------------------------------------- money

export const unit = ({ config }: Pick<State, "config">): number => unitOf(config);
export const pays = (state: State, seat: number, much: number): void => {
  state.money[seat] = (state.money[seat] ?? 0) + much;
};
/** Who cannot pay the smallest bet borrows what they began with. */
export function lends(state: State): void {
  for (const seat of seatsOf(state)) {
    if ((state.money[seat] ?? 0) >= unit(state)) continue;
    state.loans[seat] = (state.loans[seat] ?? 0) + state.config.purse;
    pays(state, seat, state.config.purse);
  }
}
/** What somebody really has. */
export const scoreOf = ({ money, loans }: Pick<State, "money" | "loans">, seat: number): number =>
  (money[seat] ?? 0) - (loans[seat] ?? 0);
/** The best first. */
export const standing = (state: Pick<State, "money" | "loans">): number[] =>
  [...state.money.keys()].sort((a, b) => scoreOf(state, b) - scoreOf(state, a) || a - b);

// ---------------------------------------------------------------- cards

/** Any card: the shoe is so big that nobody can remember what is gone. */
export function deals({ state, random }: Turn): Dealt {
  return { id: state.dealt++, card: random.int(52) };
}
export const facesOf = (cards: readonly Dealt[]): number[] => cards.map(({ card }) => card);
export const squareOf = (cards: readonly (Dealt | null)[]): Square =>
  cards.map((own) => own?.card ?? null);
export const hidden = ({ id }: Dealt): Dealt => ({ id, card: HIDDEN });

/** This card is bent open now, by them or by nobody. `first`: cards still fly to the table. */
export function bends(turn: Turn, { id }: Dealt, turner: number | null, first = false): void {
  const { state, now } = turn;
  const own = isAwake(state, turner) ? (turner as number) : null;
  state.phase = "bend";
  state.step++;
  state.bend = { id, turner: own, edges: 0 };
  state.deadline = own === null ? now + (first ? DEALT : OPENS) : timeFor(turn, own);
}
/**
 * This card is in the hand of this seat. False: it is out of it already, because the clock ran out or the same thing came
 * twice. Nobody did anything wrong then, and the page sees by itself where it lies.
 */
export function holdsCard(state: State, seat: number, id: number): boolean {
  if (!Number.isInteger(id) || id < 0 || id >= state.dealt)
    throw new GameError("There is no such card");
  if (state.phase !== "bend" || state.bend?.id !== id) return false;
  if (state.bend.turner !== seat) throw new GameError("Somebody else has that card");
  return true;
}
/** Somebody looks at an edge of it. From then on all of you see it. */
export function looks(state: State, seat: number, action: Extract<Action, { type: "bend" }>): void {
  if (action.edge !== SHORT && action.edge !== LONGSIDE) throw new GameError("It has no such edge");
  const { bend } = state;
  if (!holdsCard(state, seat, action.id) || !bend || (bend.edges & action.edge) !== 0) return;
  bend.edges = (bend.edges | action.edge) as Edges;
  state.step++;
}
export const peekAt = ({ id, card }: Dealt, edges: Edges): Peek => ({
  ...{ id, may: afterEdges(kindOf(card), edges) },
  suit: edges === 0 ? -1 : suitOf(card),
});
/** The card of these hands that is bent open now. */
export function peekOf(hands: readonly (readonly Dealt[])[], bend: Bend | null): Peek | null {
  const card = hands.flat().find(({ id }) => id === bend?.id);
  return card && bend ? peekAt(card, bend.edges) : null;
}

/** What one way to play does. */
export interface Rules {
  /** A new round. */
  begins(turn: Turn): void;
  /** The card that was bent lies open. */
  opened(turn: Turn): void;
  /** False: that is not something of this game. */
  acts(turn: Turn, seat: number, action: Action): boolean;
  /** The time of this phase is over. `bend` and `told` are the same for all, and not asked here. */
  late(turn: Turn): void;
  /** Takes out what this seat may not know. -1: somebody who only watches. */
  hides(state: State, own: number): Partial<View>;
  /** Rounds in this evening. */
  most(state: Pick<State, "config" | "chairs">): number;
}
/** The round is over. */
export function tells(turn: Turn, soon = TOLD): void {
  const { state, now } = turn;
  state.phase = "told";
  state.step++;
  state.bend = null;
  state.ready = state.chairs.map((_, s) => !isThere(state, s));
  const friends = friendsOf(state).length;
  state.deadline = friends === 1 ? null : now + (friends === 0 ? THINKS : soon);
}
