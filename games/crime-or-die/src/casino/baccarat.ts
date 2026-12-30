/**
 * Baccarat for real money: closest to 9 wins, and you bend the cards open yourself. What a card is worth, the chances and the
 * prices are those of the game on the site: `@games/cards/baccarat`. Here is what a casino adds: chips, the clock, and what is
 * yours when you walk away.
 *
 * Two ways to play, and every house has one. `squeeze`: you bet on Player or Bank, and halfway you take what that is worth, or put
 * as much again on it. `bank`: you are the bank, somebody of the house plays against you, and every win doubles what lies there.
 * The cards are drawn here, and a page only gets to know what it may see of them. Pure.
 * (Only to measure CI. Never merged.)
 */
import { HIDDEN } from "@games/cards";
import {
  afterEdges,
  backFor,
  bankChoice,
  bankTakes,
  type Chances,
  chancesOf,
  digit,
  type Edges,
  type Halfway,
  isNatural,
  isUndecided,
  kindOf,
  known,
  type LONGSIDE,
  type May,
  moreWins,
  priceOf,
  type SHORT,
  sideChoice,
  suitOf,
  takesThird,
  worth,
  worthNow,
} from "@games/cards/baccarat";
import type { Rng } from "../map/index";
import { AGAIN, FIELD, GO, LATE, UNDO } from "./board";
import type { House } from "./house";
import type { Game, Own, Paid, View } from "./table";

export type Way = "squeeze" | "bank";
export type Side = 0 | 1;
/** Player and Bank. At `bank` the first one is whoever plays against it. */
export const [AGAINST, BANK] = [0, 1] as const;
/** What somebody wants, besides chips. bank: one more card or not, and going on with all of it or taking it. */
export const [LOOKED, CARD, STAY, ON, TAKE] = [4, 5, 6, 7, 8] as const;
/**
 * Take what a bet is worth, or put as much again on it. The number of the step goes with it: a price that has just changed is
 * another price.
 */
const [TAKES, MORES, STEPS] = [16, 32, 16] as const;
export const takeAt = (step: number): number => TAKES + (step % STEPS);
export const moreAt = (step: number): number => MORES + (step % STEPS);
/** A card that bends: which one, and whether it opens (0) or which edge they look at. All of it fits in a byte. */
const [BENDS, CARDS] = [64, 48] as const;
export const bendAt = (id: number, edge: 0 | typeof SHORT | typeof LONGSIDE): number =>
  BENDS + (id % CARDS) * 4 + edge;

/** Seconds with friends: to bet, to bend a card, to look at your own two, and to choose. Alone nobody waits. */
export const [BETS, BENDS_FOR, LOOKS_FOR, CHOOSES] = [12, 12, 15, 10] as const;
/** Seconds: a card that nobody bends opens, and the first one later, because cards still fly. */
const [OPENS, DEALT] = [1.1, 1.9] as const;
/** The last card has to lie there before anybody gets money, and at `bank` all of them turn over one by one. */
const [LANDS, SHOWS] = [1.5, 3.4] as const;
/** A result stays, and somebody of the house thinks for a moment. And so much more when the dealer looks away. */
const [TOLD, THINKS, SLOW] = [2.6, 1.4, 2.5] as const;
/** `bank`: at the most so many of the biggest bets. More is not in the safe. */
export const PAYS_MOST = 10;
/** So many results stay on the sign. */
const SIGN = 12;

/** A card on the table. `HIDDEN` for who may not know it. */
export interface Dealt {
  id: number;
  card: number;
}
export type Hands = [Dealt[], Dealt[]];
/** `turner`: whose hand it is in. Null: nobody bends it, and it opens by itself. */
export interface Bend {
  id: number;
  turner: number | null;
  edges: Edges;
}
/** What everybody may know of the card that is bent now. */
export interface Peek {
  id: number;
  may: May;
  /** -1: nobody saw that yet. */
  suit: number;
}
/** 2: nobody. */
export type Won = Side | 2;
export interface Bet extends Halfway {
  side: Side;
  /** What they took for it halfway. */
  took: number | null;
}
interface Player {
  /** Every chip by itself, in the order they went down, so the last one can come back. */
  chips: number[];
  side: Side;
  bet: Bet | null;
  /** What they put down the last time, for "Again". */
  last: { side: Side; much: number } | null;
  ready: boolean;
  /** Of the round that is over: what it was about, and what they got back. */
  put: number;
  got: number;
  /** They let a card lie until the clock ran out, so they do not get the next one. */
  slow: boolean;
  /** They put down a chip too late. */
  late: boolean;
}
export type Phase = "bet" | "dare" | "look" | "choose" | "bend" | "show" | "told" | "hold";
export interface BaccaratView extends View {
  game: "baccarat";
  way: Way;
  round: number;
  /** Another number at everything that changes. */
  step: number;
  /**
   * - bet: chips go down. dare (`bank`): friends bet against it. look: both see their own two cards. choose: one more card?
   * - bend: a card is bent open. show: it lies there, or all of them turn over. hold (`bank`): go on, or take it? told: it is over.
   */
  phase: Phase;
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most that somebody can bet. */
  most: number;
  seat: number;
  hands: Hands;
  bend: Bend | null;
  peek: Peek | null;
  mine: Bet | null;
  others: { seat: number; bet: Bet | null; ready: boolean; got: number; put: number }[];
  ready: boolean;
  /** The same bet as the last time, as far as it fits, or 0 dollars. */
  again: { side: Side; much: number };
  won: Won | null;
  put: number;
  got: number;
  /** Who won, the newest first. */
  before: Won[];
  // --- bank ---
  holder: number;
  /** Who plays against it. Null: somebody of the house. */
  leader: number | null;
  /** What lies in the bank, what the holder put in, how often it won, and how much of it the house bets against. */
  pot: number;
  began: number;
  wins: number;
  house: number;
  /** Who has seen their own two cards, and who chooses now. */
  looked: [boolean, boolean];
  asks: Side | null;
  /** There is not more in the safe, so they cannot go on. */
  full: boolean;
  /** Nobody looks: a chip still fits here, of so much at most. */
  late?: [side: Side, most: number];
}

const total = (all: readonly number[]) => all.reduce((sum, much) => sum + much, 0);
const digitOf = (hand: readonly Dealt[]) => digit(hand.map(({ card }) => card));
export const hidden = ({ id }: Dealt): Dealt => ({ id, card: HIDDEN });
/** What everybody knows of a hand. */
const mayOf = (hand: readonly Dealt[], peek: Peek | null): May[] =>
  hand.flatMap(({ id, card }): May[] => {
    if (card !== HIDDEN) return [known(card)];
    return peek?.id === id ? [peek.may] : [];
  });
/** How often this side wins, as far as anybody at the table can know. */
export function chancesAt({ hands, peek }: Pick<BaccaratView, "hands" | "peek">, side: Side) {
  return chancesOf(mayOf(hands[side], peek), mayOf(hands[1 - side] ?? [], peek));
}
/** `bank`: what they have, and how often one more card wins and staying does. Null: it is not up to them. */
export function choiceFor(view: BaccaratView) {
  const { phase, asks, holder, leader, seat, hands } = view;
  if (phase !== "choose" || asks === null || (asks === BANK ? holder : leader) !== seat)
    return null;
  const has = digitOf(hands[asks]);
  const third = hands[AGAINST][2];
  const all =
    asks === BANK ? bankChoice(has, third ? worth(kindOf(third.card)) : null) : sideChoice(has);
  return { has, ...all };
}

export class BaccaratGame implements Game {
  private readonly players = new Map<number, Player>();
  private phase: Phase = "bet";
  private left = 0;
  private of = 0;
  private round = 1;
  private step_ = 0;
  private dealt = 0;
  private hands: Hands = [[], []];
  /** squeeze: how many cards of each side lie open, and which side opens first. */
  private opened: [number, number] = [0, 0];
  private first: Side = 0;
  private bend: Bend | null = null;
  private won: Won | null = null;
  private readonly before: Won[] = [];
  // bank
  private holder = 0;
  private leader: number | null = null;
  private pot = 0;
  private began = 0;
  private wins = 0;
  private looked: [boolean, boolean] = [false, false];
  private third: [boolean, boolean] = [false, false];
  private asks: Side | null = null;
  private shown = false;
  blind = false;
  /** Money that somebody gets with the next step. */
  private due: Paid[] = [];
  constructor(
    private readonly way: Way,
    private readonly house: House,
    private readonly rng: Rng,
  ) {
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) this.before.push(this.anyRound());
  }
  private card(): number {
    return this.rng.int(52);
  }
  private deals(): Dealt {
    return { id: this.dealt++, card: this.card() };
  }
  private anyRound(): Won {
    const ends = [0, 1].map(() => {
      const two = digit([this.card(), this.card()]);
      return takesThird(two) ? (two + worth(kindOf(this.card()))) % 10 : two;
    });
    const [a = 0, b = 0] = ends;
    return a === b ? 2 : a > b ? 0 : 1;
  }
  private get seats(): number[] {
    return [...this.players.keys()].sort((p, q) => p - q);
  }
  private get alone(): boolean {
    return this.players.size < 2;
  }
  private at(seat: number): Player {
    const old = this.players.get(seat);
    if (old) return old;
    const own: Player = {
      ...{ chips: [], side: 0, bet: null, last: null, ready: false },
      ...{ put: 0, got: 0, slow: false, late: false },
    };
    if (this.players.size === 0) this.holder = seat;
    this.players.set(seat, own);
    return own;
  }
  sit(seat: number) {
    this.at(seat);
    // Alone nobody was in a hurry. Who has to bet now gets all the time for it.
    if (this.phase === "bet") [this.left, this.of] = [BETS, BETS];
  }
  private goes(phase: Phase, seconds: number) {
    this.phase = phase;
    this.step_++;
    [this.left, this.of] = [seconds, seconds];
  }

  // --- A round ---

  private bets() {
    this.round++;
    [this.hands, this.opened, this.bend, this.won] = [[[], []], [0, 0], null, null];
    [this.pot, this.began, this.wins, this.leader, this.asks] = [0, 0, 0, null, null];
    [this.shown, this.looked, this.third] = [false, [false, false], [false, false]];
    for (const p of this.players.values()) {
      Object.assign(p, {
        bet: null,
        chips: [],
        ready: false,
        put: 0,
        got: 0,
        slow: false,
        late: false,
      });
    }
    this.goes("bet", BETS);
  }
  /** No more chips. */
  private closes() {
    if (this.way === "bank") {
      const own = this.at(this.holder);
      this.pot = total(own.chips);
      this.began = this.pot;
      own.last = { side: BANK, much: this.pot };
      own.put = this.pot;
      own.chips = [];
      this.house.gets(this.pot);
      this.dares();
      return;
    }
    this.locks();
    this.deal();
    const weight = (side: Side) =>
      [...this.players.values()].reduce(
        (sum, { bet }) => sum + (bet?.side === side ? bet.much : 0),
        0,
      );
    // The side with the most on it comes last: then its last card decides.
    this.first = weight(0) > weight(1) ? 1 : 0;
    this.opens(true);
  }
  /** What lies there is a bet now, and nobody can take it back. */
  private locks() {
    for (const p of this.players.values()) {
      const much = total(p.chips);
      if (much === 0) continue;
      p.bet = { side: p.side, much, more: null, took: null };
      p.last = { side: p.side, much };
      p.put = much;
      p.chips = [];
      this.house.gets(much);
    }
  }
  private deal() {
    this.hands = [
      [this.deals(), this.deals()],
      [this.deals(), this.deals()],
    ];
  }
  /** This card is bent open now, by somebody or by nobody. */
  private bends({ id }: Dealt, turner: number | null, first = false) {
    const own = turner !== null && this.players.get(turner)?.slow === false ? turner : null;
    this.bend = { id, turner: own, edges: 0 };
    this.goes("bend", own !== null ? BENDS_FOR : first ? DEALT : OPENS);
  }

  // --- The squeeze ---

  /** The card that opens now. Null: it is over. A third one comes when its hand asks for it. */
  private next(): { side: Side; card: Dealt } | null {
    const { hands, opened, first } = this;
    const order = [first, (1 - first) as Side] as const;
    for (const side of order) {
      const card = hands[side][opened[side]];
      if (card) return { side, card };
    }
    const totals = hands.map((hand) => digitOf(hand.slice(0, 2)));
    if (totals.some(isNatural)) return null;
    for (const side of order) {
      if (hands[side].length > 2 || !takesThird(totals[side] ?? 9)) continue;
      const card = this.deals();
      hands[side].push(card);
      return { side, card };
    }
    return null;
  }
  private opens(first = false) {
    const next = this.next();
    if (!next) {
      this.bend = null;
      this.goes("show", LANDS);
      return;
    }
    const { side, card } = next;
    // Who has the most on this side bends it. When nothing can change any more, nobody has to.
    const all = [...this.players].filter(([, { bet, slow }]) => bet?.side === side && !slow);
    const heavy = ([, { bet }]: (typeof all)[number]) => (bet?.much ?? 0) + (bet?.more?.much ?? 0);
    const [turner] = all.sort((p, q) => heavy(q) - heavy(p) || p[0] - q[0])[0] ?? [null];
    this.bend = null;
    this.bends(card, isUndecided(this.chances(side)) ? turner : null, first);
  }
  private chances(side: Side): Chances {
    return chancesAt({ hands: this.seenBy(-1), peek: this.peek }, side);
  }
  private takes(seat: number, what: number): void {
    const p = this.at(seat);
    const { bet } = p;
    if (this.phase !== "bend" || what !== takeAt(this.step_) || !bet || bet.took !== null) return;
    const now = this.chances(bet.side);
    if (!isUndecided(now)) return;
    bet.took = worthNow(bet, now);
    p.got = bet.took;
    this.step_++;
    this.pays(seat, bet.took, bet.much + (bet.more?.much ?? 0));
  }
  private more(seat: number, what: number, much: number, cash: number): number {
    const p = this.at(seat);
    const { bet } = p;
    const can = this.phase === "bend" && what === moreAt(this.step_) && bet && !bet.more;
    if (!can || bet.took !== null || much !== bet.much || much > cash) return 0;
    const wins = moreWins(bet, this.chances(bet.side));
    if (wins === null) return 0;
    bet.more = { much, wins };
    p.put += much;
    this.step_++;
    this.house.gets(much);
    return much;
  }
  private pays(seat: number, much: number, bet: number) {
    if (much <= 0) return;
    this.house.gives(much);
    this.due.push({ seat, much, bet });
  }
  /** Everybody has seen the last card. */
  private settles() {
    const [a, b] = this.hands.map(digitOf) as [number, number];
    this.won = a === b ? 2 : a > b ? 0 : 1;
    this.before.unshift(this.won);
    this.before.length = SIGN;
    if (this.way === "bank") {
      this.settlesBank();
      return;
    }
    for (const [seat, p] of this.players) {
      const { bet } = p;
      if (!bet || bet.took !== null) continue;
      p.got = backFor(bet, this.won === 2 ? null : this.won === bet.side);
      this.pays(seat, p.got, p.put);
    }
    this.goes("told", TOLD + (this.blind ? SLOW : 0));
  }

  // --- The bank ---

  /** What friends do not bet against it, the house does. */
  private get against(): number {
    let all = 0;
    for (const { bet } of this.players.values()) all += bet?.side === AGAINST ? bet.much : 0;
    return all;
  }
  private dares() {
    [this.hands, this.bend, this.won, this.leader, this.asks] = [[[], []], null, null, null, null];
    [this.shown, this.looked, this.third] = [false, [false, false], [false, false]];
    for (const [seat, p] of this.players) {
      if (seat !== this.holder) Object.assign(p, { bet: null, put: 0, got: 0, slow: false });
      p.ready = seat === this.holder;
    }
    if (this.alone) this.begins();
    else this.goes("dare", BETS);
  }
  /** Nobody bets against it any more: two cards each. */
  private begins() {
    this.locks();
    const all = this.seats.filter((s) => this.at(s).bet);
    const much = (s: number) => this.at(s).bet?.much ?? 0;
    this.leader = all.sort((p, q) => much(q) - much(p) || p - q)[0] ?? null;
    this.deal();
    this.looked = [this.leader === null, false];
    this.goes("look", LOOKS_FOR);
  }
  private afterLook() {
    if (this.hands.some((hand) => isNatural(digitOf(hand)))) this.showsAll();
    else this.asksFor(AGAINST);
  }
  private playerOf(side: Side): number | null {
    return side === BANK ? this.holder : this.leader;
  }
  private asksFor(side: Side) {
    this.asks = side;
    this.bend = null;
    this.goes("choose", this.playerOf(side) === null ? THINKS : CHOOSES);
  }
  private chooses(card: boolean) {
    const side = this.asks ?? AGAINST;
    this.asks = null;
    if (card) {
      const third = this.deals();
      this.hands[side].push(third);
      // It lies open for all, so who gets it bends it for all.
      this.bends(third, this.playerOf(side));
    } else if (side === AGAINST) this.asksFor(BANK);
    else this.showsAll();
  }
  /** One more card? As good as anybody could, for the house and for who is not there. */
  private wouldTake(side: Side): boolean {
    const has = digitOf(this.hands[side]);
    if (side === AGAINST) return takesThird(has);
    const third = this.hands[AGAINST][2];
    return bankTakes(has, third ? worth(kindOf(third.card)) : null);
  }
  private showsAll() {
    this.bend = null;
    this.shown = true;
    this.goes("show", SHOWS);
  }
  private settlesBank() {
    const own = this.players.get(this.holder);
    for (const [seat, p] of this.players) {
      if (!p.bet) continue;
      p.got = backFor(p.bet, this.won === 2 ? null : this.won === AGAINST);
      this.pays(seat, p.got, p.bet.much);
      p.bet = null;
    }
    if (this.won === AGAINST || !own) {
      this.pot = 0;
      this.goes("told", TOLD);
      return;
    }
    if (this.won === BANK) {
      this.pot *= 2;
      this.wins++;
    }
    this.goes("hold", this.full ? TOLD : CHOOSES);
  }
  /** As much again would be more than there is in the safe. */
  private get full(): boolean {
    return this.pot * 2 > this.house.most * PAYS_MOST;
  }
  private holds(on: boolean) {
    if (on && !this.full) return this.dares();
    const own = this.at(this.holder);
    own.got = this.pot;
    this.pays(this.holder, this.pot, own.put);
    this.pot = 0;
    this.goes("told", TOLD);
  }
  /** The bank goes on to the next one round the table. */
  private passes() {
    const { seats } = this;
    this.holder = seats.find((s) => s > this.holder) ?? seats[0] ?? 0;
  }

  // --- What somebody wants ---

  ask(seat: number, what: number, much: number, cash: number): number {
    const p = this.at(seat);
    const { phase, way } = this;
    if (what >= BENDS) return this.bendsNow(seat, what - BENDS);
    if (what >= MORES) return this.more(seat, what, much, cash);
    if (what >= TAKES) {
      this.takes(seat, what);
      return 0;
    }
    if (what === LATE) return this.late(seat, p, much, cash);
    if (way === "bank" && what >= LOOKED && what <= TAKE) {
      this.banks(seat, what);
      return 0;
    }
    // Chips: at `bank` first who holds it, and then all the others against it.
    const holds = way === "bank" && phase === "bet";
    if (phase !== "bet" && phase !== "dare") return 0;
    if ((holds && seat !== this.holder) || (phase === "dare" && seat === this.holder)) return 0;
    const chips = p.chips.length;
    if (what === UNDO) {
      p.ready = false;
      return -(p.chips.pop() ?? 0);
    }
    if (what === GO) {
      // Without a bet there is nothing to deal for. With friends somebody can also only look.
      if (chips > 0 || (!this.alone && !holds)) p.ready = true;
      return 0;
    }
    if (p.ready) return 0;
    const side: Side = way === "bank" ? (holds ? BANK : AGAINST) : what === FIELD ? 0 : 1;
    if (what === AGAIN) {
      const again = this.again(p);
      if (again.much === 0 || again.much !== much || much > cash) return 0;
      this.starts();
      [p.side, p.chips] = [again.side, [again.much]];
      return much;
    }
    if (what !== FIELD && what !== FIELD + 1) return 0;
    // All of it lies on one side: the one that they tapped last.
    if (way === "squeeze" && chips > 0 && side !== p.side) {
      p.side = side;
      return 0;
    }
    if (
      !this.house.chips.includes(much) ||
      much > cash ||
      total(p.chips) + much > this.mostFor(seat)
    ) {
      return 0;
    }
    this.starts();
    p.side = side;
    p.chips.push(much);
    return much;
  }
  private mostFor(seat: number): number {
    const { most } = this.house;
    if (this.phase !== "dare") return most;
    // Not more than there is in the bank.
    const others = this.seats.reduce(
      (sum, s) => sum + (s === seat ? 0 : total(this.at(s).chips)),
      0,
    );
    return Math.max(0, this.pot - others);
  }
  private again({ last, chips }: Player): { side: Side; much: number } {
    const fits = last && chips.length === 0 && this.phase === "bet" && last.much <= this.house.most;
    return fits ? { ...last } : { side: 0, much: 0 };
  }
  /** The first chip starts the clock for all of them. */
  private starts() {
    if (this.phase !== "bet") return;
    if (![...this.players.values()].some((p) => p.chips.length > 0)) {
      [this.left, this.of] = [BETS, BETS];
    }
  }
  private bendsNow(seat: number, code: number): number {
    const { bend } = this;
    const [n, edge] = [Math.floor(code / 4), code % 4];
    if (this.phase !== "bend" || !bend || bend.turner !== seat || bend.id % CARDS !== n) return 0;
    if (edge === 0) this.isOpen();
    else if ((bend.edges & edge) === 0) {
      bend.edges = (bend.edges | edge) as Edges;
      this.step_++;
    }
    return 0;
  }
  /** The card that was bent lies open. */
  private isOpen() {
    const id = this.bend?.id;
    const side: Side = this.hands[0].some((card) => card.id === id) ? 0 : 1;
    if (this.way === "squeeze") {
      this.opened[side]++;
      this.opens();
      return;
    }
    this.third[side] = true;
    if (side === AGAINST) this.asksFor(BANK);
    else this.showsAll();
  }
  private banks(seat: number, what: number) {
    const { phase } = this;
    if (what === LOOKED) {
      const side = ([AGAINST, BANK] as const).find((s) => this.playerOf(s) === seat);
      if (phase !== "look" || side === undefined) return;
      this.looked[side] = true;
      if (this.looked.every(Boolean)) this.afterLook();
    } else if (what === CARD || what === STAY) {
      const yours = phase === "choose" && this.asks !== null && this.playerOf(this.asks) === seat;
      if (yours) this.chooses(what === CARD);
    } else if (phase === "hold" && seat === this.holder) this.holds(what === ON);
  }

  /** On which side a chip still fits, and how much. Null: nobody won, or somebody looks. */
  private get slip(): [Side, number] | null {
    const { phase, blind, won, way } = this;
    if (way !== "squeeze" || phase !== "told" || !blind || won === null || won === 2) return null;
    return [won, this.house.chips.at(-1) ?? 1];
  }
  /** One more chip, on what won already. The dealer pays it, and gives it back. */
  private late(seat: number, p: Player, much: number, cash: number): number {
    const { slip, house } = this;
    if (!slip || p.late || much > cash || !house.chips.includes(much)) return 0;
    p.late = true;
    house.gets(much);
    p.put += much;
    p.got += much * 2;
    this.pays(seat, much * 2, much);
    return much;
  }

  // --- The time ---

  step(dt: number): Paid[] {
    const paid = this.due.splice(0);
    const all = [...this.players.values()];
    if (all.length === 0) return paid;
    const { phase, bend } = this;
    const last = () => {
      this.left -= dt;
      return this.left <= 0;
    };
    if (phase === "bet") {
      const own = this.way === "bank" ? [this.at(this.holder)] : all;
      const some = this.way === "bank" || own.some((p) => p.chips.length > 0 || p.ready);
      const late = !this.alone && some && last();
      const chips = own.some((p) => p.chips.length > 0);
      if (chips && (late || own.every((p) => p.ready))) this.closes();
      else if (late || (own.every((p) => p.ready) && !chips)) {
        // Nobody put anything down. Then somebody else may be the bank, and otherwise they wait.
        if (this.way === "bank") this.passes();
        for (const p of all) p.ready = false;
        this.goes("bet", BETS);
      }
    } else if (phase === "dare") {
      // When all of it has a bet against it, the others have nothing to do.
      const [least = 1] = this.house.chips;
      const done = [...this.players].every(
        ([seat, p]) => p.ready || (p.chips.length === 0 && this.mostFor(seat) < least),
      );
      if (last() || done) this.begins();
    } else if (phase === "look") {
      if (!this.alone && last()) {
        this.looked = [true, true];
        this.afterLook();
      }
    } else if (phase === "choose") {
      const side = this.asks ?? AGAINST;
      const waits = this.playerOf(side) === null || !this.alone;
      if (waits && last()) this.chooses(this.wouldTake(side));
    } else if (phase === "bend") {
      const by = bend?.turner ?? null;
      if ((by === null || !this.alone) && last()) {
        if (by !== null) this.at(by).slow = true;
        this.isOpen();
      }
    } else if (phase === "show") {
      if (last()) this.settles();
    } else if (phase === "hold") {
      // For who does not say it, the table takes no risk. And when the safe is empty there is nothing to choose.
      if ((this.full || !this.alone) && last()) this.holds(false);
    } else if (last()) {
      if (this.way === "bank") this.passes();
      this.bets();
    }
    return [...paid, ...this.due.splice(0)];
  }

  // --- Walking away ---

  /**
   * What their bet is worth at this moment, in parts of a dollar. At the squeeze that is what everybody knows, and what they could
   * take for it. At `bank` it goes by the real cards, also those that nobody saw: so nobody can get up because their own are bad, or
   * because those of a friend are.
   */
  private worthOf(seat: number, p: Player): number {
    const { phase, way } = this;
    const { bet } = p;
    if (phase === "bet" || phase === "told") return 0;
    if (way === "squeeze") {
      if (!bet || bet.took !== null) return 0;
      if (phase === "show") return backFor(bet, this.wonBy(bet.side));
      return worthNow(bet, this.chances(bet.side));
    }
    const [side, much] = seat === this.holder ? [BANK, this.pot] : [AGAINST, bet?.much ?? 0];
    if (phase === "hold" || phase === "dare") return much;
    const [mine, theirs] = [this.hands[side], this.hands[1 - side] ?? []];
    const all = (hand: readonly Dealt[]) => hand.map(({ card }) => known(card));
    if (phase === "show") return backFor({ much, more: null }, this.wonBy(side));
    return much * priceOf(chancesOf(all(mine), all(theirs)));
  }
  /** By the cards that lie there. Null: nobody won. */
  private wonBy(side: Side): boolean | null {
    const [a, b] = this.hands.map(digitOf) as [number, number];
    return a === b ? null : a > b === (side === 0);
  }
  private taken(seat: number): number {
    return this.due.reduce((sum, p) => sum + (p.seat === seat ? p.much : 0), 0);
  }
  owed(seat: number): number {
    const p = this.players.get(seat);
    if (!p) return 0;
    return total(p.chips) + Math.floor(this.worthOf(seat, p) + 1e-9) + this.taken(seat);
  }
  leave(seat: number): number {
    const p = this.players.get(seat);
    if (!p) return 0;
    const own = this.fairly(this.worthOf(seat, p));
    const back = own + total(p.chips) + this.taken(seat);
    this.due = this.due.filter((one) => one.seat !== seat);
    this.house.gives(own);
    this.goesOnWithout(seat);
    return back;
  }
  private goesOnWithout(seat: number) {
    const { phase, way, bend } = this;
    if (way === "bank" && seat === this.holder) {
      // Without a bank there is no hand. For the others it is over too, for just what theirs is worth.
      for (const [s, other] of this.players) {
        if (s === seat) continue;
        const chips = total(other.chips);
        if (chips > 0) this.due.push({ seat: s, much: chips, bet: chips });
        if (other.bet) this.pays(s, this.fairly(this.worthOf(s, other)), other.bet.much);
      }
      this.passes();
      this.players.delete(seat);
      this.bets();
      return;
    }
    this.players.delete(seat);
    if (this.players.size === 0) this.bets();
    else if (phase === "bend" && bend?.turner === seat) this.handsOn(bend);
    else if (way === "bank" && this.leader === seat) {
      // Somebody of the house goes on with those cards.
      this.leader = null;
      this.looked[AGAINST] = true;
      if (phase === "look" && this.looked[BANK]) this.afterLook();
      else if (phase === "choose" && this.asks === AGAINST) this.asksFor(AGAINST);
    }
  }
  /** The same card, for the next one who has money on that side. */
  private handsOn({ id, edges }: Bend) {
    if (this.way === "squeeze") this.opens();
    else {
      this.leader = null;
      this.bends({ id, card: HIDDEN }, null);
    }
    if (this.bend) this.bend.edges = edges;
  }
  /** Exactly fair, in whole dollars: half a dollar is a dollar in one of two times. */
  private fairly(much: number): number {
    const whole = Math.floor(much + 1e-9);
    return whole + (this.rng.next() < much - whole ? 1 : 0);
  }

  // --- What a page may know ---

  private seenBy(seat: number): Hands {
    return this.hands.map((hand, s) => {
      const side = s as Side;
      return hand.map((card, k) => {
        const open =
          this.way === "squeeze"
            ? k < this.opened[side]
            : this.shown || (k < 2 ? this.playerOf(side) === seat : this.third[side]);
        return open ? { ...card } : hidden(card);
      });
    }) as Hands;
  }
  private get peek(): Peek | null {
    const { bend } = this;
    const card = bend && this.hands.flat().find(({ id }) => id === bend.id);
    if (!bend || !card || this.phase !== "bend") return null;
    const { edges } = bend;
    const suit = edges === 0 ? -1 : suitOf(card.card);
    return { id: card.id, may: afterEdges(kindOf(card.card), edges), suit };
  }
  view(seat: number): Own<BaccaratView> {
    const { phase, house, slip, bend, players, way } = this;
    const own = this.at(seat);
    const lies = (p: Player): Bet | null => {
      const much = total(p.chips);
      return p.bet ?? (much > 0 ? { side: p.side, much, more: null, took: null } : null);
    };
    const runs =
      !this.alone &&
      ((phase === "bet" &&
        (way === "bank" || [...players.values()].some((p) => p.chips.length > 0 || p.ready))) ||
        phase === "dare" ||
        phase === "look" ||
        (phase === "hold" && !this.full) ||
        (phase === "choose" && this.playerOf(this.asks ?? 0) !== null) ||
        (phase === "bend" && bend?.turner != null));
    return {
      ...{ game: "baccarat", way, round: this.round, step: this.step_, phase },
      ...{ left: runs ? Math.max(0, this.left) : null, of: this.of },
      ...{ chips: house.chips, most: this.mostFor(seat), seat },
      ...{ hands: this.seenBy(seat), bend: bend && { ...bend }, peek: this.peek },
      mine: lies(own),
      others: this.seats
        .filter((s) => s !== seat)
        .map((s) => {
          const p = this.at(s);
          return { seat: s, bet: lies(p), ready: p.ready, got: p.got, put: p.put };
        }),
      ...{ ready: own.ready, again: this.again(own), won: phase === "show" ? null : this.won },
      ...{ put: own.put, got: own.got, before: [...this.before] },
      ...{ holder: this.holder, leader: this.leader, pot: this.pot, began: this.began },
      ...{ wins: this.wins, house: Math.max(0, this.pot - this.against) },
      ...{ looked: [...this.looked] as [boolean, boolean], asks: this.asks, full: this.full },
      ...(slip && !own.late && { late: slip }),
    };
  }
}
