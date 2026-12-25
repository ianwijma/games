/**
 * Fast poker: the cards and the hands of Hold'em, but everybody chooses at the same moment. The only game here against each
 * other. Two cards, choose, three on the table, choose, the last two, choose, show. A step costs one, two and four times the
 * first one, and once in every step somebody can double it. So a hand costs at most fourteen times the first step, and whoever
 * has that much can sit down. Nobody is ever all in, and there is one pot. Pure.
 *
 * Guests of the casino fill up the table to four, with money out of the purse of the house.
 */
import type { Rng } from "../map/index";
import { HIDDEN, rankOf, suitOf } from "./cards";
import type { House } from "./house";
import { heightOf, worthOf } from "./ranks";
import type { Game, Own, Paid, View } from "./table";

/** What somebody can ask for. `IN`: deal me in. The last three cost what `PokerView.price` says. */
export const [IN, OUT, STAY, TWICE] = [0, 1, 2, 3] as const;
/**
 * - wait: whoever wants to play says so. step: everybody chooses. raised: somebody doubled, and the others follow or go.
 *   show: the cards are open, and somebody has the pot.
 */
export type PokerPhase = "wait" | "step" | "raised" | "show";
/** What the three steps cost, in first steps, and what a hand can cost at most. */
const STEPS = [1, 2, 4] as const;
export const MOST = 14;
/** Seconds to say that they play, to choose, to follow, and to look at the cards. */
export const POKER_TIME = { wait: 8, step: 12, raised: 8, show: 6 } as const;
/** So many play at least, with the guests of the house. */
const TABLE = 4;
const STOOLS = 7;

interface Player {
  /** A guest of the casino, whom nobody plays. */
  guest: boolean;
  /** They are in this hand, or want to be in the next one. */
  plays: boolean;
  out: boolean;
  cards: number[];
  chose: typeof OUT | typeof STAY | typeof TWICE | null;
  /** They doubled, the last time that everybody chose. */
  twice: boolean;
  /** What they put in the pot in this hand, how much that was before this choice, and what they got out of it. */
  put: number;
  was: number;
  got: number;
  /** At the end of a hand: they want to be in the next one. */
  next: boolean;
}
export interface PokerSeat {
  seat: number;
  guest: boolean;
  plays: boolean;
  out: boolean;
  /** They chose already in this step. What, nobody sees before all of them did. */
  done: boolean;
  /** The last time that everybody chose they doubled. */
  twice: boolean;
  put: number;
  got: number;
  /** Open only at the end, and your own. */
  cards: number[];
}
export interface PokerView extends View {
  game: "poker";
  round: number;
  phase: PokerPhase;
  /** Which of the three steps it is. */
  step: number;
  left: number | null;
  /** The first step of a hand, in dollars. */
  first: number;
  /** What it costs to stay now, and to double. In "raised": to follow. */
  price: number;
  board: number[];
  pot: number;
  seats: PokerSeat[];
  seat: number;
  /** What they have now, in words. */
  hand: string;
}

const fresh = (guest: boolean): Player => ({
  ...{ guest, plays: false, out: false, cards: [], chose: null, twice: false },
  ...{ put: 0, was: 0, got: 0, next: false },
});

/** From 0 to 1: how good a guest thinks that their hand is. */
export function feels(cards: readonly number[], board: readonly number[]): number {
  if (board.length === 0) {
    const [a = 0, b = 0] = cards;
    const [x, y] = [heightOf(a), heightOf(b)];
    if (x === y) return 0.62 + (x / 14) * 0.38;
    const near = Math.abs(x - y) <= 2 ? 0.05 : 0;
    const suited = suitOf(a) === suitOf(b) ? 0.06 : 0;
    return ((x + y) / 28) * 0.52 + near + suited;
  }
  const { kind } = worthOf([...cards, ...board]);
  // What lies on the table everybody has.
  const own = kind - worthOf(board).kind;
  const high = Math.max(...cards.map(heightOf)) / 14;
  if (own <= 0) return 0.14 + high * 0.2;
  if (kind === 1) {
    const pair = cards.find((c) => board.some((o) => rankOf(o) === rankOf(c))) ?? cards[0] ?? 0;
    return 0.42 + (heightOf(pair) / 14) * 0.18;
  }
  return Math.min(1, 0.6 + kind * 0.07);
}

export class Poker implements Game {
  private readonly players = new Map<number, Player>();
  private phase: PokerPhase = "wait";
  private left: number = POKER_TIME.wait;
  private stepNow = 0;
  private round = 0;
  /** All that lies on the table now, and what lay there before everybody began to choose. */
  pot = 0;
  private potWas = 0;
  private board: number[] = [];
  private deck: number[] = [];
  constructor(
    private readonly house: House,
    private readonly rng: Rng,
  ) {}
  private get first(): number {
    return this.house.chips[0] ?? 5;
  }
  /** What this step costs without doubling. */
  private get costs(): number {
    return this.first * (STEPS[this.stepNow] ?? 1);
  }
  private at(seat: number): Player {
    const old = this.players.get(seat);
    if (old && !old.guest) return old;
    // A guest of the casino gets up for somebody who plays. What they put in stays there.
    const own = fresh(false);
    this.players.set(seat, own);
    return own;
  }
  private get humans(): Player[] {
    return [...this.players.values()].filter((p) => !p.guest);
  }
  /** Those who still have cards. */
  private get left_(): Player[] {
    return [...this.players.values()].filter((p) => p.plays && !p.out);
  }

  sit(seat: number) {
    this.at(seat);
  }
  ask(seat: number, what: number, _much: number, cash: number): number {
    const p = this.at(seat);
    const { phase, costs, first } = this;
    if (phase === "wait") {
      if (what === IN && !p.plays && cash >= first * MOST) {
        if (!this.humans.some((o) => o.plays)) this.left = POKER_TIME.wait;
        p.plays = true;
      } else if (what === OUT) p.plays = false;
      return 0;
    }
    if (phase === "show") {
      // Nobody has to look at the cards until the time is over, when all of them want to go on.
      if (what === IN && cash >= first * MOST) p.next = true;
      if (this.humans.every((o) => o.next)) this.left = 0;
      return 0;
    }
    if (!p.plays || p.out || p.chose !== null) return 0;
    if (what === OUT) {
      p.chose = OUT;
      return 0;
    }
    if (phase === "step" && (what === STAY || what === TWICE)) {
      const much = what === TWICE ? costs * 2 : costs;
      return this.pays(p, what, much, cash);
    }
    if (phase === "raised" && what === STAY) return this.pays(p, STAY, costs, cash);
    return 0;
  }
  private pays(p: Player, what: typeof STAY | typeof TWICE, much: number, cash: number): number {
    if (much > cash) return 0;
    p.chose = what;
    p.put += much;
    this.pot += much;
    return much;
  }

  step(dt: number): Paid[] {
    const { phase, humans } = this;
    if (phase === "wait") {
      const ready = humans.filter((p) => p.plays);
      if (ready.length === 0) return [];
      this.left -= dt;
      if (ready.length === humans.length || this.left <= 0) this.deal();
      return [];
    }
    if (phase === "show") {
      this.left -= dt;
      if (this.left <= 0) this.clear();
      return [];
    }
    // Alone against the guests of the house nobody is in a hurry.
    if (humans.length > 1) this.left -= dt;
    const open = this.left_.filter((p) => p.chose === null);
    if (open.some((p) => !p.guest) && this.left > 0) return [];
    // The guests come last, so nobody can see on their page what they are going to do. They never know what others chose.
    for (const p of open) {
      if (p.guest) this.thinks(p);
      else p.chose = OUT;
    }
    return phase === "step" ? this.chosen() : this.followed();
  }
  private deal() {
    this.round++;
    this.deck = Array.from({ length: 52 }, (_, k) => k);
    for (let k = 51; k > 0; k--) {
      const o = this.rng.int(k + 1);
      [this.deck[k], this.deck[o]] = [this.deck[o] as number, this.deck[k] as number];
    }
    // Guests on stools that nobody sits on, as long as the house can pay for them.
    const need = TABLE - this.humans.filter((p) => p.plays).length;
    const able = Math.floor(this.house.purse / (this.first * MOST));
    for (let seat = 0, k = 0; seat < STOOLS && k < Math.min(need, able); seat++) {
      if (this.players.has(seat)) continue;
      this.players.set(seat, { ...fresh(true), plays: true });
      k++;
    }
    for (const p of this.left_) p.cards = [this.draw(), this.draw()];
    this.stepNow = 0;
    this.asks("step", this.left_);
  }
  private draw(): number {
    return this.deck.pop() ?? 0;
  }
  /** These have to choose now. What is in the pot until here everybody may know. */
  private asks(phase: "step" | "raised", who: readonly Player[]) {
    [this.phase, this.left] = [phase, POKER_TIME[phase]];
    for (const p of who) p.chose = null;
    for (const p of this.players.values()) p.was = p.put;
    this.potWas = this.pot;
  }
  /** A guest of the house chooses, and pays out of the purse. */
  private thinks(p: Player) {
    const { costs, house, phase, rng } = this;
    const good = feels(p.cards, this.board);
    const roll = rng.next();
    // Now and then one of them bluffs, and it takes more to stay when it costs more.
    const doubles = phase === "step" && (good > 0.74 || roll < 0.035);
    const stays =
      phase === "step" ? good > 0.3 + this.stepNow * 0.05 || roll < 0.1 : good > 0.42 || roll < 0.2;
    const much = doubles ? costs * 2 : costs;
    if (!(doubles || stays) || house.purse < much) {
      p.chose = OUT;
      return;
    }
    house.gives(much);
    this.pays(p, doubles ? TWICE : STAY, much, much);
  }
  /** All of them chose. */
  private chosen(): Paid[] {
    for (const p of this.left_) {
      p.out = p.chose === OUT;
      p.twice = p.chose === TWICE;
    }
    const behind = this.left_.filter((p) => p.chose === STAY);
    if (behind.length === 0 || !this.left_.some((p) => p.twice)) return this.next();
    this.asks("raised", behind);
    return [];
  }
  private followed(): Paid[] {
    for (const p of this.left_) if (p.chose === OUT) p.out = true;
    return this.next();
  }
  /** More cards on the table, or the end. */
  private next(): Paid[] {
    if (this.left_.length < 2 || this.stepNow === 2) return this.show();
    this.stepNow++;
    const many = this.stepNow === 1 ? 3 : 2;
    for (let k = 0; k < many; k++) this.board.push(this.draw());
    this.asks("step", this.left_);
    return [];
  }
  private show(): Paid[] {
    const { house, players } = this;
    [this.phase, this.left] = ["show", POKER_TIME.show];
    const still = [...players].filter(([, p]) => p.plays && !p.out);
    // When all of them went, the pot is for the house.
    if (still.length === 0) house.gets(this.pot);
    const scores = still.map(([, p]) => worthOf([...p.cards, ...this.board]).score);
    const best = Math.max(...scores);
    const winners = still.filter((_, k) => scores[k] === best);
    const each = Math.floor(this.pot / Math.max(1, winners.length));
    let rest = still.length === 0 ? 0 : this.pot - each * winners.length;
    const out: Paid[] = [];
    for (const [seat, p] of winners) {
      // A dollar that cannot be shared goes to the first of them.
      p.got = each + rest;
      rest = 0;
      if (p.guest) house.gets(p.got);
      else out.push({ seat, much: p.got, bet: p.put });
    }
    return out;
  }
  private clear() {
    for (const [seat, p] of [...this.players]) {
      if (p.guest) this.players.delete(seat);
      else this.players.set(seat, { ...fresh(false), plays: p.next });
    }
    [this.pot, this.potWas, this.board, this.stepNow] = [0, 0, [], 0];
    [this.phase, this.left] = ["wait", POKER_TIME.wait];
  }

  /** A hand does not go on after a reload: then everybody has their own money back. */
  owed(seat: number): number {
    const p = this.players.get(seat);
    return p && this.phase !== "show" ? p.put : 0;
  }
  /** Whoever gets up is out, and what they put in stays in the pot. */
  leave(seat: number): number {
    this.players.delete(seat);
    return 0;
  }
  view(seat: number): Own<PokerView> {
    const { phase, board, round, costs, humans } = this;
    const own = this.at(seat);
    // What the others chose would show in what they paid. So until all of them did, only your own counts.
    const secret = phase === "step" || phase === "raised";
    const pot = secret ? this.potWas + own.put - own.was : this.pot;
    const running = humans.length > 1 && (phase !== "wait" || humans.some((p) => p.plays));
    const seats = [...this.players]
      .sort(([a], [b]) => a - b)
      .map(([n, p]): PokerSeat => {
        const { guest, plays, out, twice, got } = p;
        const put = secret && n !== seat ? p.was : p.put;
        const open = n === seat || (phase === "show" && plays && !out && this.left_.length > 1);
        const cards = open ? [...p.cards] : p.cards.map(() => HIDDEN);
        const done = phase === "wait" ? plays : phase === "show" ? p.next : p.chose !== null;
        return { seat: n, guest, plays, out, done, twice, put, got, cards };
      });
    const hand = own.cards.length > 0 ? worthOf([...own.cards, ...board]).name : "";
    return {
      ...{ game: "poker", round, phase, step: this.stepNow },
      left: running && phase !== "show" ? Math.max(0, this.left) : null,
      ...{ first: this.first, price: costs, board: [...board], pot, seats, seat, hand },
    };
  }
}
