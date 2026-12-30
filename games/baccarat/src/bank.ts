/**
 * Hold the bank: how it was played before there were casinos. One of you is the bank and puts in a pot, and the others
 * bet against it, or one of them against all of it: banco! Two hidden hands, and both sides choose themselves whether
 * they want a third card, that lies open. When the bank wins it grows, and they choose: go on, or take it. Pure.
 */
import { bankTakes, digit, isNatural, kindOf, TAKES_AT_FIVE, worth } from "@games/cards/baccarat";
import { GameError } from "@games/game";
import { guestDares, guestGoesOn, guestStake } from "./crew";
import {
  type Action,
  allDone,
  type Banked,
  bends,
  DEALT,
  type Dealt,
  deals,
  facesOf,
  friendsOf,
  guestAt,
  hidden,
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
  timeFor,
  unit,
} from "./state";

/** Everything opens at the end: that takes so long on a page, whatever the cards are. */
export const SHOWS = 3400;
/** So long a computer player thinks about "go on" or "take it": then you can shout. */
export const DOUBTS = 4200;
/** When nobody dares, and when somebody took their money, there is less to see. */
const SOON = 6000;
/** All of it, alone. */
export const BANCO = -1;

/** The hand of who bets against the bank, and that of the bank. */
export const [AGAINST, OWN] = [0, 1] as const;
const total = (cards: readonly Dealt[]) => digit(facesOf(cards));
/** From the seat after the bank, round the table: who comes first. */
const around = ({ chairs, bank }: Pick<State, "chairs" | "bank">): number[] =>
  chairs.slice(1).map((_, k) => (bank.holder + 1 + k) % chairs.length);
/** Whose hand this is. */
export const playerOf = ({ holder, leader }: Pick<Banked, "holder" | "leader">, side: Side) =>
  side === OWN ? holder : leader;

/** How much goes in? */
function asksStake(turn: Turn): void {
  const { state } = turn;
  state.phase = "stake";
  state.step++;
  state.deadline = timeFor(turn, state.bank.holder);
}
function stakes(turn: Turn, much: number): void {
  const { state } = turn;
  pays(state, state.bank.holder, -much);
  state.bank.pot = much;
  asksDares(turn);
}
/** Who bets against it? Everybody chooses at the same moment. */
function asksDares(turn: Turn): void {
  const { state, random, now } = turn;
  const { bank, money } = state;
  const { holder, pot } = bank;
  Object.assign(bank, fresh(state));
  state.phase = "dare";
  state.step++;
  state.bend = null;
  state.deadline = null;
  bank.dares = seatsOf(state).map((seat) => {
    const guest = guestAt(state, seat);
    if (seat === holder || !guest) return null;
    return guestDares(guest, { pot, money: money[seat] ?? 0, unit: unit(state) }, random);
  });
  state.ready = seatsOf(state).map((s) => s === holder || !isThere(state, s));
  if (darers(state).length === 0) state.deadline = now + THINKS;
}
const darers = (state: State) => friendsOf(state).filter((s) => s !== state.bank.holder);
/** All have said it: who is in, and for how much. */
function dares(turn: Turn): void {
  const { state } = turn;
  const { bank, money } = state;
  const order = around(state);
  const banco = order.find((s) => {
    const dare = bank.dares[s];
    return dare === BANCO || (dare === bank.pot && dare > 0);
  });
  bank.bets = seatsOf(state).map(() => 0);
  let left = bank.pot;
  for (const seat of banco === undefined ? order : [banco]) {
    const much =
      banco === undefined ? Math.min(left, bank.dares[seat] ?? 0, money[seat] ?? 0) : left;
    bank.bets[seat] = much;
    pays(state, seat, -much);
    left -= much;
  }
  bank.banco = banco ?? null;
  const most = Math.max(...bank.bets);
  if (most === 0) {
    closes(turn, "nobody");
    return;
  }
  bank.leader = order.find((s) => bank.bets[s] === most) ?? null;
  bank.hands = [
    [deals(turn), deals(turn)],
    [deals(turn), deals(turn)],
  ];
  state.phase = "look";
  state.step++;
  bank.looked = [!isThere(state, bank.leader), !isThere(state, bank.holder)];
  // Two computers: you still have to see the cards come.
  state.deadline = turn.now + DEALT;
  if (!bank.looked.every(Boolean)) looked(turn);
}
/** Both look at their own two cards, at the same time. */
function looked(turn: Turn): void {
  const { state } = turn;
  const { bank } = state;
  const waits = ([AGAINST, OWN] as const).find((side) => !bank.looked[side]);
  if (waits === undefined) afterLook(turn);
  else state.deadline = timeFor(turn, playerOf(bank, waits) ?? 0);
}
function afterLook(turn: Turn): void {
  const { hands } = turn.state.bank;
  if (hands.some((hand) => isNatural(total(hand)))) shows(turn);
  else asks(turn, AGAINST);
}
/** One more card, or not? */
function asks(turn: Turn, side: Side): void {
  const { state } = turn;
  state.phase = "choose";
  state.step++;
  state.bend = null;
  state.bank.asks = side;
  state.deadline = timeFor(turn, playerOf(state.bank, side) ?? 0);
}
function chooses(turn: Turn, card: boolean): void {
  const { state } = turn;
  const { bank } = state;
  const side = bank.asks ?? AGAINST;
  bank.asks = null;
  if (card) {
    const third = deals(turn);
    bank.hands[side].push(third);
    // It lies open for all, so who gets it bends it for all.
    bends(turn, third, playerOf(bank, side));
  } else if (side === AGAINST) asks(turn, OWN);
  else shows(turn);
}
/** What this seat does without somebody who thinks: a computer player, or for who is gone. */
function plays({ state, random }: Turn, side: Side): boolean {
  const { hands } = state.bank;
  const own = total(hands[side]);
  if (side === AGAINST) return own < 5 || (own === 5 && random.next() < TAKES_AT_FIVE);
  const third = hands[AGAINST][2];
  return bankTakes(own, third ? worth(kindOf(third.card)) : null);
}
/** Everything opens. */
function shows(turn: Turn): void {
  const { state, now } = turn;
  state.phase = "show";
  state.step++;
  state.bend = null;
  state.bank.shown = true;
  state.deadline = now + SHOWS;
}
/** Everybody has seen both hands. */
function settles(turn: Turn): void {
  const { state, now } = turn;
  const { bank } = state;
  const [a, b] = bank.hands.map(total) as [number, number];
  const all = bank.bets.reduce((sum, bet) => sum + bet, 0);
  const won = a === b ? "tie" : a > b ? "side" : "bank";
  state.gains = seatsOf(state).map(() => 0);
  for (const [seat, bet] of bank.bets.entries()) {
    if (won === "tie") pays(state, seat, bet);
    if (won === "side") pays(state, seat, bet * 2);
    if (won !== "tie") state.gains[seat] = won === "side" ? bet : -bet;
  }
  if (won === "side") {
    // What nobody bet against stays theirs.
    pays(state, bank.holder, bank.pot - all);
    state.gains[bank.holder] = -all;
    bank.pot = 0;
    closes(turn, won);
    return;
  }
  if (won === "bank") {
    bank.pot += all;
    bank.wins++;
    state.gains[bank.holder] = all;
  }
  bank.end = won;
  state.phase = "hold";
  state.step++;
  bank.shouts = seatsOf(state).map(() => null);
  state.deadline = guestAt(state, bank.holder) ? now + DOUBTS : timeFor(turn, bank.holder);
}
/** Go on with all of it, or take it? */
function holds(turn: Turn, on: boolean): void {
  const { state } = turn;
  const { bank } = state;
  if (on) {
    asksDares(turn);
    return;
  }
  pays(state, bank.holder, bank.pot);
  state.gains = seatsOf(state).map((s) => (s === bank.holder ? bank.pot : 0));
  closes(turn, "took");
}
/** A computer player listens to you. When as many shout this as that, it does what it always does. */
function guestHolds({ state, random }: Turn): boolean {
  const { bank } = state;
  const guest = guestAt(state, bank.holder);
  const votes = bank.shouts.reduce((n, s) => n + (s === "on" ? 1 : s === "take" ? -1 : 0), 0);
  if (votes !== 0) return votes > 0;
  return guest !== null && guestGoesOn(guest, bank.wins, random);
}
/** This bank is over. */
function closes(turn: Turn, end: Banked["end"]): void {
  const { state } = turn;
  const { bank } = state;
  bank.end = end;
  if (end === "nobody") {
    pays(state, bank.holder, bank.pot);
    state.gains = seatsOf(state).map(() => 0);
  }
  tells(turn, end === "side" ? undefined : SOON);
}
/** A hand that has not begun. */
const fresh = (state: Pick<State, "chairs">) =>
  ({
    dares: state.chairs.map(() => null),
    bets: state.chairs.map(() => 0),
    ...{ banco: null, leader: null, hands: [[], []], looked: [false, false], asks: null },
    ...{ third: [false, false], shown: false, end: null, shouts: state.chairs.map(() => null) },
  }) satisfies Partial<Banked>;

const amount = (much: number, least: number, most: number): number => {
  if (!Number.isInteger(much) || much < least || much > most) {
    throw new GameError("That is not an amount you can choose");
  }
  return much;
};

export const bank: Rules = {
  most: ({ config, chairs }) => config.times * chairs.length,
  begins(turn) {
    const { state } = turn;
    lends(state);
    const holder = (state.round - 1) % state.chairs.length;
    state.bank = { ...fresh(state), holder, pot: 0, wins: 0 };
    state.ready = state.chairs.map(() => true);
    asksStake(turn);
  },
  opened(turn) {
    const { bank: own, bend } = turn.state;
    const side = own.hands[AGAINST].some(({ id }) => id === bend?.id) ? AGAINST : OWN;
    own.third[side] = true;
    if (side === AGAINST) asks(turn, OWN);
    else shows(turn);
  },
  acts(turn, seat, action: Action) {
    const { state } = turn;
    const { bank: own, money } = state;
    const has = money[seat] ?? 0;
    const late = "step" in action && action.step !== state.step;
    /** Only they, and only now. */
    const only = (phase: State["phase"], who: number | null) => {
      if (state.phase !== phase || late) throw new GameError("That moment is over");
      if (who !== seat) throw new GameError("That is not up to you now");
      isHere(state, seat);
    };
    switch (action.type) {
      case "stake":
        only("stake", own.holder);
        stakes(turn, amount(action.much, unit(state), has));
        return true;
      case "dare": {
        if (seat === own.holder) throw new GameError("You are the bank");
        only("dare", seat);
        const { much } = action;
        if (much === BANCO && has < own.pot) throw new GameError("You do not have that much");
        own.dares[seat] = much === BANCO ? BANCO : amount(much, 0, Math.min(has, own.pot));
        state.ready[seat] = true;
        if (allDone(turn, darers(state))) dares(turn);
        return true;
      }
      case "looked": {
        if (state.phase !== "look" || late) throw new GameError("That moment is over");
        const side = ([AGAINST, OWN] as const).find((s) => playerOf(own, s) === seat);
        if (side === undefined) throw new GameError("Those are not your cards");
        isHere(state, seat);
        own.looked[side] = true;
        looked(turn);
        return true;
      }
      case "choose":
        only("choose", playerOf(own, own.asks ?? AGAINST));
        chooses(turn, action.card === true);
        return true;
      case "hold":
        only("hold", own.holder);
        holds(turn, action.on === true);
        return true;
      case "shout": {
        if (state.phase !== "hold") throw new GameError("Nobody hears that now");
        if (seat === own.holder) throw new GameError("It is your bank");
        if (action.shout !== "on" && action.shout !== "take") throw new GameError("Shout what?");
        own.shouts[seat] = action.shout;
        isHere(state, seat);
        return true;
      }
      default:
        return false;
    }
  },
  late(turn) {
    const { state, random } = turn;
    const { bank: own, phase, money } = state;
    const guest = guestAt(state, own.holder);
    if (phase === "stake") {
      misses(state, [own.holder]);
      const has = money[own.holder] ?? 0;
      stakes(turn, guest ? guestStake(guest, has, unit(state), random) : unit(state));
    } else if (phase === "dare") {
      misses(
        state,
        darers(state).filter((s) => !state.ready[s]),
      );
      dares(turn);
    } else if (phase === "look") {
      const slow = ([AGAINST, OWN] as const).filter((side) => !own.looked[side]);
      misses(
        state,
        slow.flatMap((side) => playerOf(own, side) ?? []),
      );
      own.looked = [true, true];
      afterLook(turn);
    } else if (phase === "choose") {
      const side = own.asks ?? AGAINST;
      misses(state, [playerOf(own, side) ?? 0]);
      chooses(turn, plays(turn, side));
    } else if (phase === "show") settles(turn);
    else if (phase === "hold") {
      misses(state, [own.holder]);
      // For who does not say it, the table takes no risk.
      holds(turn, guest ? guestHolds(turn) : false);
    }
  },
  hides({ bank: own, bend, phase }, seat) {
    const hands = own.hands.map((hand, side) => {
      const mine = playerOf(own, side as Side) === seat && seat >= 0;
      return hand.map((card, k) => {
        const open = own.shown || (k < 2 ? mine : own.third[side as Side]);
        return open ? card : hidden(card);
      });
    }) as [Dealt[], Dealt[]];
    return {
      bank: {
        ...own,
        hands,
        // Everybody says it at the same moment.
        dares: phase === "dare" ? own.dares.map((d, s) => (s === seat ? d : null)) : own.dares,
      },
      peek: peekOf(own.hands, bend),
    };
  },
};
