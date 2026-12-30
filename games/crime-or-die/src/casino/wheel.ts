/**
 * The money wheel for real money. The wheel itself, its pegs and its leather, is that of the game on the site:
 * `@games/wheels/upright`. Here is what every wheel in a casino has in common: who swings it, how long that takes, and the clock.
 *
 * Every kind of house has its own way to play: `wheelcolours.ts` in back rooms and slot halls, `wheelstay.ts` in casinos. The house
 * keeps nothing in either of them. Somebody swings it with their own hand, and where it ends is drawn when they let go: from then on
 * nobody can change a thing. Every page finds the same swing, and says nothing before it stands. Pure.
 */
import {
  type Feel,
  feelOf,
  type Hangs,
  hangsFrom,
  hangsIn,
  LEAST,
  MOST,
  pegsOf,
  type Swing,
  type Swung,
  seekSwing,
} from "@games/wheels/upright";
import type { Rng } from "../map/index";
import type { Sitter } from "./dome";
import type { House } from "./house";
import type { Game, Own, Paid, TableView, View } from "./table";

export type WheelWay = "colours" | "stay";
export const WEDGES = 24;
/** Three seconds shorter than on the site: here the city goes on while it turns. A swing takes 6 to 9. */
export const FEEL: Feel = feelOf(WEDGES, { slows: 1.4 });

/** They have enough, and take their money. As at the dome. */
export const TAKE = 4;
/** What a swing is on its way: how hard, in turns a second, and from where. */
export type Hand = readonly number[];
export const handOf = (speed: number, { at, peg }: Hangs): Hand => [speed, at, peg];

/** Seconds with friends: to bet, to swing it, and to choose. Alone nobody waits. */
export const [BETS, SWINGS, CHOOSES] = [12, 10, 9] as const;
/** So much later than the page of who swung it can see it the money comes: other pages begin a moment later. */
const AFTER = 0.25;
/** So many swings are tried in one step, to find the one that ends where it has to. Long before it is there. */
const TRIES = 2;
/** The table swings it for who does not: from so hard to so hard. */
const ITSELF = [0.8, 1.4] as const;

export interface Roll extends Swung {
  id: number;
  seat: number;
}
export interface WheelBase extends View {
  game: "moneywheel";
  /**
   * - bet: chips go down. swing: it waits for `turn`. turns: nobody knows yet where it ends.
   * - choose (`stay`): do they stay on? told: this is how it ended, and everybody looks.
   */
  phase: "bet" | "swing" | "turns" | "choose" | "told";
  /** Who swings it. */
  turn: number;
  /** They can swing it now. Alone that is as soon as there is something on it. */
  swings: boolean;
  /** How many swings there were at this wheel. */
  n: number;
  hangs: Hangs;
  /** The last swing, and how many seconds ago it was let go. */
  roll: (Roll & { since: number }) | null;
  seat: number;
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most that somebody can put on something simple. */
  most: number;
  ready: boolean;
  /** Dollars of the same bet as the last time, or 0. */
  again: number;
  /** How often they got money here, the last time how much, and what they had put in for it. 0 as soon as they bet again. */
  round: number;
  won: number;
  bet: number;
  /** How much richer or poorer the last swing made them. */
  gain: number;
}

export abstract class WheelTable<P extends Sitter = Sitter> implements Game {
  protected readonly players = new Map<number, P>();
  protected phase: WheelBase["phase"] = "bet";
  protected turn = 0;
  protected n = 0;
  protected hangs: Hangs;
  protected roll: Roll | null = null;
  /** The search for the swing that goes on now, and that swing. */
  private seek: ReturnType<typeof seekSwing> | null = null;
  private swing: Swing | null = null;
  private since = 0;
  private left = 0;
  private of = 0;
  blind = false;
  private readonly due: Paid[] = [];
  constructor(
    protected readonly house: House,
    protected readonly rng: Rng,
  ) {
    this.hangs = hangsIn(WEDGES, rng.int(WEDGES));
  }

  // --- For every way to play ---

  protected abstract joins(): P;
  /** They have something on it. */
  protected abstract isOn(p: P): boolean;
  /** Alone there is no "ready": can it be swung as it is now? */
  protected abstract get free(): boolean;
  /** Nobody can change anything any more. */
  protected abstract locks(): void;
  /** It stands, and everybody can see it. */
  protected abstract lands(wedge: number): void;
  /** Everybody has seen it. */
  protected abstract goesOn(): void;
  /** They bet or choose: the clock ran out, or not yet. */
  protected abstract runs(late: boolean): void;
  protected abstract does(seat: number, p: P, what: number, much: number, cash: number): number;
  /** What of their money is on it now. `wedge`: where it is going to end, when it turns. */
  protected abstract holdsOf(p: P, wedge: number | null): number;
  /** Nobody stands here any more, or nobody who is on. */
  protected abstract clears(): void;
  /** They walk away from what they could still take back. */
  protected abstract drops(p: P): void;
  abstract view(seat: number): Own<TableView>;

  // --- Who stands there ---

  protected get seats(): number[] {
    return [...this.players.keys()].sort((p, q) => p - q);
  }
  protected get all(): P[] {
    return [...this.players.values()];
  }
  protected get alone(): boolean {
    return this.players.size < 2;
  }
  protected get on(): number[] {
    return this.seats.filter((s) => this.isOn(this.players.get(s) as P));
  }
  sit(seat: number) {
    if (this.players.has(seat)) return;
    if (this.players.size === 0) this.turn = seat;
    this.players.set(seat, this.joins());
    // Until now nobody was in a hurry, so they have all the time from here on. A result goes on as it did.
    if (this.players.size === 2 && this.hurries) this.clock(BETS);
  }
  protected after(seat: number, all: readonly number[]): number {
    return all.find((s) => s > seat) ?? all[0] ?? seat;
  }
  protected clock(seconds: number) {
    [this.left, this.of] = [seconds, seconds];
  }

  // --- The wheel ---

  /** It waits for the next one of those who are on. */
  protected asksToSwing() {
    this.phase = "swing";
    this.turn = this.after(this.turn, this.on);
    this.clock(SWINGS);
  }
  private maySwing(seat: number): boolean {
    if (this.phase === "swing") return seat === this.turn;
    return this.alone && this.players.has(seat) && this.free;
  }
  /** They let go of it: swing number `n` of this wheel. It comes from somebody else's computer, so it can be anything. */
  throws(seat: number, n: number, [speed = 0, at, peg]: Hand) {
    const hard = Math.abs(speed);
    if (!this.maySwing(seat) || n !== this.n + 1 || !(hard >= LEAST && hard <= MOST)) return;
    this.goes(seat, speed, hangsFrom({ at, peg }, this.hangs, WEDGES));
  }
  private goes(seat: number, speed: number, from: Hangs) {
    this.locks();
    const drawn = { wedge: this.rng.int(WEDGES), seed: this.rng.int(2 ** 31) };
    this.n++;
    this.roll = { id: this.n, seat, from, speed, drawn };
    this.phase = "turns";
    this.since = 0;
    this.swing = null;
    this.seek = seekSwing({ ...from, speed }, pegsOf(WEDGES), FEEL, drawn);
  }
  private turns(dt: number) {
    this.since += dt;
    if (this.seek) {
      this.swing = this.seek.look(TRIES);
      if (this.swing) this.seek = null;
    }
    const { swing, roll } = this;
    if (!swing || !roll?.drawn || this.since < swing.sure + AFTER) return;
    this.hangs = { at: swing.end.at, peg: swing.end.peg };
    this.lands(roll.drawn.wedge);
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    const p = this.players.get(seat);
    return p ? this.does(seat, p, what, much, cash) : 0;
  }

  // --- The time ---

  /** Somebody waits for somebody else, so the clock runs. */
  protected get hurries(): boolean {
    return !this.alone && this.phase !== "told" && this.phase !== "turns";
  }
  step(dt: number): Paid[] {
    if (this.players.size === 0) return this.due.splice(0);
    const { phase } = this;
    if (phase === "turns") this.turns(dt);
    else if (phase === "told") {
      this.left -= dt;
      if (this.left <= 0) this.goesOn();
    } else {
      if (this.hurries) this.left -= dt;
      const late = this.hurries && this.left <= 0;
      if (phase !== "swing") this.runs(late);
      else if (late) {
        const [least, most] = ITSELF;
        const speed = least + this.rng.next() * (most - least);
        this.goes(this.turn, this.rng.next() < 0.5 ? speed : -speed, this.hangs);
      }
    }
    return this.due.splice(0);
  }

  // --- Money ---

  /** Exactly fair, in whole dollars: half a dollar is a dollar in one of two times. */
  protected fairly(much: number): number {
    const whole = Math.floor(much + 1e-9);
    return whole + (this.rng.next() < much - whole ? 1 : 0);
  }
  /** They get this much, and had put in so much. */
  protected pays(seat: number, p: Sitter, money: number, bet: number) {
    this.house.gives(money);
    Object.assign(p, { paid: p.paid + 1, won: money, bet, gain: money - bet });
    this.due.push({ seat, much: money, bet });
  }
  private comes(seat: number): number {
    return this.due.reduce((all, one) => all + (one.seat === seat ? one.much : 0), 0);
  }
  /** Where it is going to end. Null: it does not turn. */
  private get ends(): number | null {
    return this.phase === "turns" ? (this.roll?.drawn?.wedge ?? null) : null;
  }
  owed(seat: number): number {
    const p = this.players.get(seat);
    return p ? Math.floor(this.holdsOf(p, this.ends) + 1e-9) + this.comes(seat) : 0;
  }
  /** Once it is let go they take what it brings, also when they do not wait for it. Before that what lies there. */
  leave(seat: number): number {
    const p = this.players.get(seat);
    if (!p) return 0;
    const comes = this.comes(seat);
    const rest = this.due.filter((one) => one.seat !== seat);
    this.due.splice(0, this.due.length, ...rest);
    const much = this.fairly(this.holdsOf(p, this.ends));
    this.drops(p);
    this.house.gives(much);
    this.players.delete(seat);
    if (this.players.size === 0) {
      [this.seek, this.swing, this.roll] = [null, null, null];
      this.clears();
    } else if (this.phase === "swing" || this.phase === "choose") {
      if (this.on.length === 0) this.clears();
      else if (this.phase === "swing" && this.turn === seat) this.asksToSwing();
    }
    return much + comes;
  }

  protected common(seat: number, own: Sitter): Own<WheelBase> {
    const { roll, phase, house } = this;
    return {
      ...{ game: "moneywheel", phase, turn: this.turn, n: this.n, hangs: this.hangs, seat },
      swings: this.maySwing(seat),
      roll: roll && { ...roll, since: Math.round(this.since * 1000) / 1000 },
      ...{ left: this.hurries ? Math.max(0, this.left) : null, of: this.of },
      ...{ chips: house.chips, most: house.most, ready: own.ready, again: 0 },
      ...{ round: own.paid, won: own.won, bet: own.bet, gain: own.gain },
    };
  }
}
