/**
 * Blackjack against the house, for up to five at one table. Nobody waits for somebody else: at every step all of them choose
 * at the same moment, and then the cards come. Four decks, the dealer stands on 17, an ace with a ten pays 3 to 2, you can
 * hit, stand and double. Whoever plays well loses about 1% of what they bet. Pure.
 */
import type { Rng } from "../map/index";
import { countOf, HIDDEN, isNatural, Shoe } from "./cards";
import type { House } from "./house";
import type { Game, Own, Paid, View } from "./table";

/** What somebody can ask for. With `BET` comes a chip, and with `DOUBLE` as much as they have bet. */
export const [BET, UNDO, DEAL, HIT, STAND, DOUBLE] = [0, 1, 2, 3, 4, 5] as const;
/**
 * - bet: chips go on the table. turn: everybody who still plays chooses. dealer: the dealer draws. paid: who got what.
 */
export type Phase = "bet" | "turn" | "dealer" | "paid";
/** Seconds to bet, and to choose, when more than one sits there. Alone nobody is in a hurry. */
export const [BETS, CHOOSES]: readonly [bets: number, chooses: number] = [10, 9];
/** Seconds between two cards of the dealer, and to look at what came of it. */
const [DRAWS, LOOKS] = [0.8, 3.4];
/** What somebody got: they lost, it was a draw, they won, or they won with an ace and a ten. */
export type Outcome = "lost" | "draw" | "won" | "natural";

interface Hand {
  bet: number;
  /** What they had on it the last time, for "Again". */
  last: number;
  /** No more chips: as far as they are concerned the cards can come. */
  ready: boolean;
  /** They are in this round. */
  plays: boolean;
  cards: number[];
  /** No more cards. */
  done: boolean;
  chose: typeof HIT | typeof STAND | typeof DOUBLE | null;
  outcome: Outcome | null;
  /** What they got back, with their own bet in it. */
  got: number;
}
/** A hand as everybody at the table may see it. */
export interface HandView {
  seat: number;
  bet: number;
  cards: number[];
  /** In this step they chose already, or they take no more cards. */
  done: boolean;
  outcome: Outcome | null;
  got: number;
}
export interface BlackjackView extends View {
  game: "blackjack";
  round: number;
  phase: Phase;
  /** Seconds left to choose. Null: nobody is in a hurry. */
  left: number | null;
  chips: readonly number[];
  /** The most on one hand, before doubling. */
  most: number;
  dealer: number[];
  hands: HandView[];
  /** Which of them is yours. */
  seat: number;
  ready: boolean;
  last: number;
}

const fresh = (last = 0): Hand => ({
  ...{ bet: 0, last, ready: false, plays: false, cards: [], done: false },
  ...{ chose: null, outcome: null, got: 0 },
});

export class Blackjack implements Game {
  private readonly hands = new Map<number, Hand>();
  private dealer: number[] = [];
  private phase: Phase = "bet";
  private left = BETS;
  private round = 0;
  private readonly shoe: Shoe;
  constructor(
    private readonly house: House,
    rng: Rng,
  ) {
    this.shoe = new Shoe(rng);
  }

  private handOf(seat: number): Hand {
    const old = this.hands.get(seat);
    if (old) return old;
    const own = fresh();
    this.hands.set(seat, own);
    return own;
  }
  /** Those in this round, in the order of their seats. */
  private get players(): Hand[] {
    return [...this.hands]
      .sort(([p], [q]) => p - q)
      .map(([, h]) => h)
      .filter((h) => h.plays);
  }
  /** Alone at the table: then nothing happens before they say so. */
  private get alone(): boolean {
    return this.hands.size < 2;
  }

  sit(seat: number) {
    this.handOf(seat);
  }
  ask(seat: number, what: number, much: number, cash: number): number {
    const { house, phase } = this;
    const h = this.handOf(seat);
    if (phase === "bet") {
      if (what === BET) {
        const fits = h.bet + much <= house.most && much <= cash && house.purse >= 1;
        if (!house.chips.includes(much) || !fits || h.ready) return 0;
        // The first chip starts the clock for all of them.
        if (![...this.hands.values()].some((o) => o.bet > 0)) this.left = BETS;
        h.bet += much;
        return much;
      }
      if (what === UNDO && h.bet > 0) {
        const back = h.bet;
        Object.assign(h, { bet: 0, ready: false });
        return -back;
      }
      if (what === DEAL && h.bet > 0) h.ready = true;
      return 0;
    }
    if (phase !== "turn" || !h.plays || h.done || h.chose !== null) return 0;
    if (what === HIT || what === STAND) h.chose = what;
    // Only with the first two cards, and only for as much again.
    if (what === DOUBLE && h.cards.length === 2 && much === h.bet && much <= cash) {
      h.chose = DOUBLE;
      house.gets(much);
      h.bet += much;
      return much;
    }
    return 0;
  }

  step(dt: number): Paid[] {
    if (this.phase === "bet") this.betting(dt);
    else if (this.phase === "turn") this.choosing(dt);
    else {
      this.left -= dt;
      if (this.left > 0) return [];
      if (this.phase === "dealer") return this.dealing();
      this.clear();
    }
    return [];
  }
  private betting(dt: number) {
    const all = [...this.hands.values()];
    if (!all.some((h) => h.bet > 0)) return;
    if (!this.alone) this.left -= dt;
    // Whoever does not bet does not hold up the others for longer than the clock.
    if (this.left <= 0 || all.every((h) => h.ready)) this.deal();
  }
  private deal() {
    const { shoe, house } = this;
    shoe.tidy();
    this.round++;
    for (const h of this.hands.values()) {
      h.plays = h.bet > 0;
      if (!h.plays) continue;
      house.gets(h.bet);
      Object.assign(h, { last: h.bet, cards: [shoe.draw(), shoe.draw()] });
      h.done = isNatural(h.cards);
    }
    this.dealer = [shoe.draw(), shoe.draw()];
    // With 21 the dealer says so at once, before anybody doubles.
    if (isNatural(this.dealer) || this.players.every((h) => h.done)) this.turnToDealer(1.6);
    else [this.phase, this.left] = ["turn", CHOOSES];
  }
  private choosing(dt: number) {
    const open = this.players.filter((h) => !h.done);
    if (!this.alone) this.left -= dt;
    if (this.left > 0 && open.some((h) => h.chose === null)) return;
    for (const h of open) {
      // Nothing said is no more cards.
      const what = h.chose ?? STAND;
      if (what !== STAND) h.cards.push(this.shoe.draw());
      h.done = what !== HIT || countOf(h.cards).sum >= 21;
      h.chose = null;
    }
    this.left = CHOOSES;
    if (open.every((h) => h.done)) this.turnToDealer(DRAWS);
  }
  private turnToDealer(wait: number) {
    [this.phase, this.left] = ["dealer", wait];
  }
  /** One more card for the dealer, or the end of the round. */
  private dealing(): Paid[] {
    // Against who is over 21 already, or has an ace with a ten, the dealer needs no more cards.
    const fights = this.players.some((h) => countOf(h.cards).sum <= 21 && !isNatural(h.cards));
    if (fights && countOf(this.dealer).sum < 17) {
      this.dealer.push(this.shoe.draw());
      this.left = DRAWS;
      return [];
    }
    [this.phase, this.left] = ["paid", LOOKS];
    return this.pays();
  }
  private outcomeOf(h: Hand): Outcome {
    const [own, other] = [countOf(h.cards).sum, countOf(this.dealer).sum];
    const [mine, theirs] = [isNatural(h.cards), isNatural(this.dealer)];
    if (own > 21) return "lost";
    if (mine || theirs) return mine && theirs ? "draw" : mine ? "natural" : "lost";
    if (other > 21 || own > other) return "won";
    return own === other ? "draw" : "lost";
  }
  private pays(): Paid[] {
    const { house } = this;
    const all = [...this.hands].filter(([, h]) => h.plays);
    for (const [, h] of all) h.outcome = this.outcomeOf(h);
    const won = (h: Hand) =>
      h.outcome === "won" ? h.bet : h.outcome === "natural" ? Math.floor(h.bet * 1.5) : 0;
    // What they bet themselves comes first, and is always there. The rest they share, when there is not enough for all of it.
    for (const [, h] of all) if (h.outcome !== "lost") h.got = house.gives(h.bet);
    const asks = all.reduce((sum, [, h]) => sum + won(h), 0);
    const share = Math.min(1, house.purse / Math.max(1, asks));
    for (const [, h] of all) h.got += house.gives(Math.floor(won(h) * share));
    return all.flatMap(([seat, h]) => (h.got > 0 ? [{ seat, much: h.got, bet: h.bet }] : []));
  }
  private clear() {
    for (const [seat, h] of this.hands) this.hands.set(seat, fresh(h.last));
    this.dealer = [];
    [this.phase, this.left] = ["bet", BETS];
  }

  /** Before the cards all of it, and then half: whoever leaves in the middle of a hand gives it up. */
  owed(seat: number): number {
    const h = this.hands.get(seat);
    if (!h) return 0;
    if (this.phase === "bet") return h.bet;
    return this.phase === "turn" && h.plays && !h.done ? Math.floor(h.bet / 2) : 0;
  }
  leave(seat: number): number {
    const much = this.owed(seat);
    this.hands.delete(seat);
    // On the table it was not in the purse yet.
    return this.phase === "bet" ? much : this.house.gives(much);
  }
  view(seat: number): Own<BlackjackView> {
    const { phase, house, dealer, round } = this;
    const own = this.handOf(seat);
    const open = phase === "bet" || phase === "turn";
    const waits = open && !this.alone && (phase === "turn" || this.left < BETS);
    const hands = [...this.hands]
      .sort(([p], [q]) => p - q)
      .map(([n, h]): HandView => {
        const { bet, cards, outcome, got } = h;
        const done = phase === "turn" ? h.done || h.chose !== null : h.ready;
        return { seat: n, bet, cards: [...cards], done, outcome, got };
      });
    return {
      ...{ game: "blackjack", round, phase, left: waits ? Math.max(0, this.left) : null },
      ...{ chips: house.chips, most: house.most, hands, seat },
      // The second card of the dealer is for nobody, as long as somebody can still choose.
      dealer: phase === "turn" ? [dealer[0] ?? HIDDEN, HIDDEN] : [...dealer],
      ...{ ready: own.ready, last: own.last },
    };
  }
  /** The hidden card, for whoever stands where they should not. Null: there is none now. */
  get secret(): number | null {
    return this.phase === "turn" ? (this.dealer[1] ?? null) : null;
  }
}
