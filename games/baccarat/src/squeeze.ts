/**
 * The squeeze: Player against Bank, with one rule for both. Everybody bets on a side, and who bet the most on it bends its
 * cards open. All see the same, so all the time a bet has a fair price: take that, or put as much again on it. Pure.
 */
import {
  type Chances,
  chancesOf,
  digit,
  isNatural,
  known,
  type May,
  paysNow,
  priceOf,
  takesThird,
} from "@games/cards/baccarat";
import { GameError } from "@games/game";
import { guestBet, guestHalfway, guestSide } from "./crew";
import {
  type Action,
  allDone,
  type Bet,
  bends,
  type Dealt,
  deals,
  facesOf,
  friendsOf,
  guestAt,
  hidden,
  isAwake,
  isHere,
  isThere,
  lends,
  misses,
  pays,
  peekOf,
  type Rules,
  type Side,
  type State,
  seatsOf,
  THINKS,
  type Turn,
  tells,
  unit,
  type View,
} from "./state";

export const SIDES = [0, 1] as const;
/** What everybody knows of both hands: every card as what it can be. */
export function knownOf({ squeeze, peek }: Pick<View, "squeeze" | "peek">): [May[], May[]] {
  const of = (side: Side) =>
    squeeze.hands[side].flatMap(({ id, card }, k): May[] => {
      if (k < squeeze.opened[side]) return [known(card)];
      return peek?.id === id ? [peek.may] : [];
    });
  return [of(0), of(1)];
}
/** How often this side wins, as far as anybody can know. */
export function chancesFor(view: Pick<View, "squeeze" | "peek">, side: Side): Chances {
  const hands = knownOf(view);
  return chancesOf(hands[side], hands[1 - side] ?? []);
}
/** What this bet is worth now, in whole dollars. */
export const worthNow = ({ much, more }: Bet, now: Chances): number =>
  Math.round(
    much * priceOf(now) + (more ? (more.much + more.wins) * now.win + more.much * now.tie : 0),
  );
/** What as much again would win now. Null: it is decided. */
export function moreWins({ much }: Bet, now: Chances): number | null {
  const each = paysNow(now);
  return each === null ? null : Math.round(much * each);
}
/** It can still go both ways, or end in a draw. */
const isOpen = ({ win, tie }: Chances) =>
  [win, tie, 1 - win - tie].filter((part) => part > 0.005).length > 1;

const sees = (state: State) => rules.hides(state, -1) as Pick<View, "squeeze" | "peek">;

/** Money on both sides: that of friends, or of everybody. */
function weightOf(state: State, side: Side, friends: boolean): number {
  return state.squeeze.bets.reduce(
    (sum, bet, s) => sum + (bet?.side === side && (!friends || !guestAt(state, s)) ? bet.much : 0),
    0,
  );
}
/** No more bets: two cards each. */
function begins(turn: Turn): void {
  const { state } = turn;
  const { squeeze } = state;
  for (const [seat, bet] of squeeze.bets.entries()) if (bet) pays(state, seat, -bet.much);
  squeeze.hands = [
    [deals(turn), deals(turn)],
    [deals(turn), deals(turn)],
  ];
  squeeze.opened = [0, 0];
  const lead =
    weightOf(state, 0, true) - weightOf(state, 1, true) ||
    weightOf(state, 0, false) - weightOf(state, 1, false);
  // The side with the most on it comes last: then its last card decides.
  squeeze.first = lead > 0 ? 1 : 0;
  next(turn, true);
}
/** The card that opens now, or null: it is over. A third one comes when its hand asks for it. */
function nextCard(turn: Turn): { side: Side; card: Dealt } | null {
  const { hands, opened, first } = turn.state.squeeze;
  const order: Side[] = [first, (1 - first) as Side];
  for (const side of order) {
    const card = hands[side][opened[side]];
    if (card) return { side, card };
  }
  const totals = hands.map((hand) => digit(facesOf(hand.slice(0, 2))));
  if (totals.some(isNatural)) return null;
  for (const side of order) {
    if (hands[side].length > 2 || !takesThird(totals[side] ?? 9)) continue;
    const card = deals(turn);
    hands[side].push(card);
    return { side, card };
  }
  return null;
}
/** Who bet the most on this side. Friends first: a computer has no fingers. */
function turnerOf(state: State, side: Side): number | null {
  const all = state.squeeze.bets.flatMap((bet, s) =>
    bet?.side === side && isAwake(state, s) ? [{ s, much: bet.much + (bet.more?.much ?? 0) }] : [],
  );
  return all.sort((a, b) => b.much - a.much || a.s - b.s)[0]?.s ?? null;
}
function next(turn: Turn, first = false): void {
  const { state } = turn;
  const found = nextCard(turn);
  if (!found) {
    ends(turn);
    return;
  }
  const { side, card } = found;
  // When nothing can change any more, nobody has to bend anything.
  bends(turn, card, null, first);
  const turner = turnerOf(state, side);
  if (turner !== null && isOpen(chancesFor(sees(state), side))) bends(turn, card, turner, first);
}
/** The computer players see what you see, and do something now and then. */
function halfway({ state, random }: Turn): void {
  for (const [seat, bet] of state.squeeze.bets.entries()) {
    const guest = guestAt(state, seat);
    if (!guest || !bet || bet.took !== null || bet.more) continue;
    const now = chancesFor(sees(state), bet.side);
    if (!isOpen(now)) continue;
    const does = guestHalfway(guest, now.win, random);
    if (does === "take") takes(state, seat, bet, now);
    if (does === "more" && (state.money[seat] ?? 0) >= bet.much) puts(state, seat, bet, now);
  }
}
function takes(state: State, seat: number, bet: Bet, now: Chances): void {
  bet.took = worthNow(bet, now);
  pays(state, seat, bet.took);
}
function puts(state: State, seat: number, bet: Bet, now: Chances): boolean {
  const wins = moreWins(bet, now);
  if (wins === null) return false;
  bet.more = { much: bet.much, wins };
  pays(state, seat, -bet.much);
  return true;
}
/** Both hands lie open. */
function ends(turn: Turn): void {
  const { state } = turn;
  const { squeeze } = state;
  const [player = 0, bank = 0] = squeeze.hands.map((hand) => digit(facesOf(hand)));
  const won = player === bank ? 2 : player > bank ? 0 : 1;
  squeeze.road.push(won);
  state.gains = squeeze.bets.map((bet, seat) => {
    if (!bet) return 0;
    const { much, more, took, side } = bet;
    const back =
      won === 2
        ? much + (more?.much ?? 0)
        : won === side
          ? much * 2 + (more ? more.much + more.wins : 0)
          : 0;
    if (took === null) pays(state, seat, back);
    return (took ?? back) - much - (more?.much ?? 0);
  });
  tells(turn);
}

function readBet(state: State, seat: number, action: Extract<Action, { type: "bet" }>): Bet | null {
  const { side, much } = action;
  if (side !== 0 && side !== 1) throw new GameError("Player, or Bank");
  if (!Number.isInteger(much) || much < 0) throw new GameError("That is not a bet");
  if (much > (state.money[seat] ?? 0)) throw new GameError("You do not have that much");
  return much === 0 ? null : { side, much, more: null, took: null };
}
/** Halfway: the bet that this seat still has, and its chances. */
function openBet(state: State, seat: number, step: number): { bet: Bet; now: Chances } {
  if (state.phase !== "bend") throw new GameError("No card is open now");
  if (step !== state.step) throw new GameError("The price has just changed");
  const bet = state.squeeze.bets[seat];
  if (!bet || bet.took !== null) throw new GameError("You have nothing on the table");
  const now = chancesFor(sees(state), bet.side);
  if (!isOpen(now)) throw new GameError("It is decided already");
  return { bet, now };
}

const rules: Rules = {
  most: ({ config }) => config.rounds,
  begins(turn) {
    const { state, random } = turn;
    lends(state);
    const { road } = state.squeeze;
    const last = road.filter((won): won is Side => won !== 2).at(-1);
    state.phase = "bet";
    state.squeeze = { bets: [], hands: [[], []], opened: [0, 0], first: 0, road };
    state.squeeze.bets = seatsOf(state).map((seat): Bet | null => {
      const guest = guestAt(state, seat);
      if (!guest) return null;
      return {
        side: guestSide(guest, last ?? null, random),
        much: guestBet(guest, state.money[seat] ?? 0, unit(state), random),
        ...{ more: null, took: null },
      };
    });
    state.ready = seatsOf(state).map((s) => !isThere(state, s));
    state.deadline = friendsOf(state).length === 0 ? turn.now + THINKS : null;
  },
  opened(turn) {
    const { squeeze, bend } = turn.state;
    const side = squeeze.hands.findIndex((hand) => hand.some(({ id }) => id === bend?.id)) as Side;
    squeeze.opened[side]++;
    // The price is another one now, and they may do something with it before the next card.
    turn.state.bend = null;
    halfway(turn);
    next(turn);
  },
  acts(turn, seat, action) {
    const { state } = turn;
    if (action.type === "bet") {
      const late = state.phase !== "bet" || action.round !== state.round;
      if (late) throw new GameError("No more bets");
      state.squeeze.bets[seat] = readBet(state, seat, action);
      state.ready[seat] = action.ready === true;
      isHere(state, seat);
      if (allDone(turn, friendsOf(state))) begins(turn);
      return true;
    }
    if (action.type === "take") {
      const { bet, now } = openBet(state, seat, action.step);
      takes(state, seat, bet, now);
      isHere(state, seat);
      return true;
    }
    if (action.type === "more") {
      const { bet, now } = openBet(state, seat, action.step);
      if (bet.more) throw new GameError("Only once in a round");
      if ((state.money[seat] ?? 0) < bet.much) throw new GameError("You do not have that much");
      if (!puts(state, seat, bet, now)) throw new GameError("It is decided already");
      isHere(state, seat);
      return true;
    }
    return false;
  },
  late(turn) {
    const { state } = turn;
    misses(
      state,
      friendsOf(state).filter((s) => !state.ready[s] && !state.squeeze.bets[s]),
    );
    begins(turn);
  },
  hides({ squeeze: own, bend }) {
    return {
      squeeze: {
        ...own,
        hands: own.hands.map((hand, side) =>
          hand.map((card, k) => (k < own.opened[side as Side] ? card : hidden(card))),
        ) as [Dealt[], Dealt[]],
      },
      peek: peekOf(own.hands, bend),
    };
  },
};
export const squeeze = rules;
