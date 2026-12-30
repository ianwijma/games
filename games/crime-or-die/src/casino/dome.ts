/**
 * Three dice under a dome, for real money. The dome, the sums and how somebody lies are those of the game on the site:
 * `@games/tumble`. Here is what every table with a dome has in common: who shakes, who opens it, which numbers a page may know, and
 * the clock.
 *
 * Every house has its own way to play: `domeliar.ts` in back rooms, `domestreak.ts` in slot halls and `domeopen.ts` in casinos. The
 * house keeps nothing in any of them. The numbers are drawn here when somebody has shaken, and nobody gets them before the dome is
 * up. Only who has hold of it hears what comes, and from then on nothing can be changed. Pure.
 */
import type { Rng } from "../map/index";
import { FIELD } from "./board";
import type { House } from "./house";
import type { Game, Own, Paid, TableView, View } from "./table";

export type DomeWay = "liar" | "streak" | "open";
/** See `DomeView` in `@games/tumble/dome`: the picture asks the same. */
export type DomePhase = "shake" | "bet" | "look" | "judge" | "guess" | "open" | "told";

/**
 * What somebody can ask for besides chips (`board.ts`). Take their money, shake all three, shake but leave the one that lies outside,
 * take hold of the dome, and have it open.
 */
export const [TAKE, SHAKE, KEEP, HOLD, LIFT] = [4, 5, 6, 7, 8] as const;
/** `streak`: as high or higher than the last one, as low or lower, or first another die. */
export const [HIGHER, LOWER, WAIT] = [40, 41, 42] as const;
/** `liar`: they play for this much, or not after all. They believe it, or they do not. */
export const [IN, OUT, BELIEVE, DOUBT] = [50, 51, 52, 53] as const;
/** `liar`: "at least so many", and which die they show: see `sayOf`. */
export const SAY = 60;
/** Added to what is about the dice that lie there now: a tap that comes too late does nothing. */
const ODD = 128;
export const timed = (what: number, { n, opened }: Pick<DomeBase, "n" | "opened">): number =>
  what + ((n + opened.length) % 2) * ODD;
/** These are about a moment. A chip is not. */
const isTimed = (what: number) =>
  (what >= TAKE && what <= LIFT) || (what >= HIGHER && what <= WAIT) || what >= BELIEVE;

/** Seconds with friends: to bet, to shake, to choose, and to open it. Alone nobody waits. */
export const [BETS, SHAKES, CHOOSES, OPENS] = [14, 12, 10, 10] as const;
/** Seconds that a page needs to show a shake, or a die, of somebody else. */
export const [SHOWN, LIT] = [2, 1.2] as const;
/** Seconds that a result stays: one that decides something, and one die of three. */
const [LONG, BRIEF] = [2.6, 1.2] as const;
/** Alone nobody has to catch up. */
const ALONE = 1.5;
/** So many times the biggest bet is the most that a bet can bring: more is not in the safe. */
const PAYS_MOST = 10;
/** So many results stay on the sign. */
const SIGN = 10;
export const capOf = ({ most, chips }: Pick<House, "most" | "chips">): number =>
  // The smallest chip fits everywhere, also on the total that comes once in 216 times.
  Math.max(most * PAYS_MOST, (chips[0] ?? 1) * 216);

/** What a page hears of any table with a dome. */
export interface DomeBase extends View {
  game: "dice";
  phase: DomePhase;
  /** Who has the dome, or -1: the table opens it itself. */
  turn: number;
  /** `liar`: who has to believe it. */
  judge: number | null;
  /** How many shakes there were. */
  n: number;
  /** What came to light under the dome, and how many come with the next lift. */
  opened: number[];
  opens: number;
  /** `liar`: what lies outside, for all to see. And whether it stayed there. */
  out: number | null;
  stays: boolean;
  /** `liar`: all three, for who looked. */
  mine: number[] | null;
  /** What comes to light now, for who has hold of the dome. */
  next: number[] | null;
  seat: number;
  /** Seconds left, and how many there were. Null: nobody is in a hurry. */
  left: number | null;
  of: number;
  chips: readonly number[];
  /** The most that somebody can put in, and the most that it can bring. */
  most: number;
  cap: number;
  /** The totals, the newest first. */
  before: number[];
  /** How often they got money here, the last time how much, and what they had put in for it. 0 as soon as they bet again. */
  round: number;
  won: number;
  bet: number;
  /** How much richer or poorer the last one made them. */
  gain: number;
}
/** What the table knows of somebody, whatever they play. */
export interface Sitter {
  ready: boolean;
  paid: number;
  won: number;
  bet: number;
  gain: number;
}
export const sitter = (): Sitter => ({ ready: false, paid: 0, won: 0, bet: 0, gain: 0 });
export const sum = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0);

export abstract class DomeTable<P extends Sitter = Sitter> implements Game {
  protected readonly players = new Map<number, P>();
  protected abstract phase: DomePhase;
  protected turn = 0;
  protected judge: number | null = null;
  protected n = 0;
  /** What lies there, in the order in which it comes to light. And those of them that did. */
  protected eyes: number[] = [];
  protected opened: number[] = [];
  protected opens = 1;
  /** `liar`: which of `eyes` lies outside. */
  protected outside: number | null = null;
  protected stays = false;
  /** Who opens it has hold of the dome, and may know what comes. */
  protected holds = false;
  /** Who lifted it last with their own hand, or -1. */
  private lifter = -1;
  protected readonly before: number[] = [];
  private left = 0;
  private of = 0;
  blind = false;
  /** Money that comes as soon as a page can have shown why. */
  private readonly later: { paid: Paid; after: number }[] = [];
  constructor(
    protected readonly house: House,
    protected readonly rng: Rng,
  ) {
    // A sign that is empty says that nobody ever played here.
    for (let k = 0; k < SIGN; k++) this.before.push(this.die() + this.die() + this.die());
  }

  // --- For every way to play ---

  /** What they want, when it is not about the dome. */
  protected abstract does(seat: number, what: number, much: number, cash: number): number;
  /** Somebody who is alone needs no "ready": what they can take hold of now. Null: first they have to say something. */
  protected abstract get free(): "shake" | "open" | null;
  /** Nobody can change anything any more. */
  protected abstract locks(): void;
  protected abstract hasShaken(): void;
  /** `came`: what just came to light. */
  protected abstract hasLifted(came: number[]): void;
  /** Everybody has seen it. */
  protected abstract goesOn(): void;
  /** The clock ran out, or everybody is ready. */
  protected abstract runs(late: boolean): void;
  protected abstract joins(): P;
  /** Nobody sits here any more. */
  protected abstract clears(): void;
  /** What of their money is on the table now, and what they did not lose yet when they walk away. */
  protected abstract holdsOf(p: P, seat: number): number;
  protected abstract gone(seat: number, p: P): void;
  abstract view(seat: number): Own<TableView>;

  // --- Luck ---

  protected die(): number {
    return this.rng.int(6) + 1;
  }
  /** Exactly fair, in whole dollars: half a dollar is a dollar in one of two times. */
  protected fairly(much: number): number {
    const whole = Math.floor(much + 1e-9);
    return whole + (this.rng.next() < much - whole ? 1 : 0);
  }

  // --- Who sits there ---

  protected get seats(): number[] {
    return [...this.players.keys()].sort((p, q) => p - q);
  }
  protected get alone(): boolean {
    return this.players.size < 2;
  }
  sit(seat: number) {
    if (this.players.has(seat)) return;
    if (this.players.size === 0) this.turn = seat;
    const calm = !this.hurries;
    this.players.set(seat, this.joins());
    // Until now nobody was in a hurry, so they have all the time from here on.
    if (calm) this.clock(SHAKES);
  }
  /** The next one round the table who may. */
  protected after(seat: number, all: readonly number[] = this.seats): number {
    return all.find((s) => s > seat) ?? all[0] ?? -1;
  }
  protected clock(seconds: number) {
    [this.left, this.of] = [seconds, seconds];
  }

  // --- The dome ---

  /** The phase as the pages see it. */
  protected get shown(): DomePhase {
    return (this.alone && this.free) || this.phase;
  }
  protected get opener(): number {
    return this.judge ?? this.turn;
  }
  /** What the pages see open under it. A dome that is going to be shaken is closed. */
  private get lies(): number[] {
    return this.shown === "shake" ? [] : [...this.opened];
  }
  /** Those that are still under it, in the order in which they come to light. */
  protected get hidden(): number[] {
    return this.eyes.filter((_, k) => k !== this.outside).slice(this.opened.length);
  }
  /** What lies open now, also outside. When somebody has hold of the dome they know the next one too. */
  protected get known(): number[] {
    return [...this.opened, ...(this.holds ? this.hidden.slice(0, this.opens) : [])];
  }
  protected shakes(keep = false) {
    this.locks();
    const { eyes, outside } = this;
    const left = keep && outside !== null ? eyes[outside] : undefined;
    this.n++;
    this.stays = left !== undefined;
    this.eyes = [left ?? this.die(), this.die(), this.die()];
    this.outside = left === undefined ? null : 0;
    [this.opened, this.holds] = [[], false];
    this.hasShaken();
  }
  private takesHold() {
    if (this.holds) return;
    this.locks();
    this.phase = "open";
    this.holds = true;
    this.clock(OPENS);
  }
  protected lifts() {
    this.locks();
    const came = this.hidden.slice(0, this.opens);
    this.lifter = this.holds ? this.opener : -1;
    this.holds = false;
    this.phase = "told";
    this.opened.push(...came);
    const all = this.hidden.length === 0;
    if (all) {
      this.before.unshift(sum(this.eyes));
      this.before.length = SIGN;
    }
    this.clock(all ? (this.slow ? LONG : ALONE) : this.slow ? BRIEF : 0);
    this.hasLifted(came);
  }
  /** Some page has to catch up with what somebody else does. */
  protected get slow(): boolean {
    return !this.alone;
  }
  /** It may be opened now, by `turn` or by who did not believe it. */
  protected asksToOpen(many = 1) {
    this.phase = "open";
    this.opens = many;
    this.clock(this.opener < 0 ? LIT / 2 : OPENS);
  }

  ask(seat: number, what: number, much: number, cash: number): number {
    if (!this.players.has(seat)) return 0;
    const does = what % ODD;
    const { shown, n, lies } = this;
    if (isTimed(does) && what !== timed(does, { n, opened: lies })) return 0;
    if (does === SHAKE || does === KEEP) {
      if (shown === "shake" && seat === this.turn) this.shakes(does === KEEP);
      return 0;
    }
    if (does === HOLD || does === LIFT) {
      if (shown !== "open" || seat !== this.opener) return 0;
      this.takesHold();
      if (does === LIFT) this.lifts();
      return 0;
    }
    return this.does(seat, does, much, cash);
  }

  // --- The time ---

  step(dt: number): Paid[] {
    const paid: Paid[] = [];
    for (const one of this.later) one.after -= dt;
    for (let k = this.later.length - 1; k >= 0; k--) {
      const one = this.later[k];
      if (one && one.after <= 0) {
        paid.push(one.paid);
        this.later.splice(k, 1);
      }
    }
    if (this.players.size === 0) return paid;
    const { phase } = this;
    if (phase === "told" || (phase === "open" && this.opener < 0)) {
      this.left -= dt;
      if (this.left > 0) return paid;
      if (phase === "told") this.goesOn();
      else this.lifts();
      return paid;
    }
    if (this.hurries) this.left -= dt;
    this.runs(this.hurries && this.left <= 0);
    return paid;
  }
  /** Somebody waits for somebody else, so the clock runs. */
  protected abstract get hurries(): boolean;

  // --- Money ---

  /** They get this much, and had put in so much. `after`: seconds until their page can have shown why. */
  protected pays(seat: number, own: Sitter, money: number, bet: number, after = 0) {
    this.house.gives(money);
    Object.assign(own, { paid: own.paid + 1, won: money, bet, gain: money - bet });
    this.later.push({ paid: { seat, much: money, bet }, after });
  }
  /** Seconds until this page has shown what was lifted: whoever did it saw it already. */
  protected until(seat: number): number {
    return seat === this.lifter ? 0 : LIT;
  }
  protected loses(own: Sitter, bet: number) {
    Object.assign(own, { won: 0, bet, gain: -bet });
  }
  private comes(seat: number): number {
    return sum(this.later.filter((o) => o.paid.seat === seat).map((o) => o.paid.much));
  }
  owed(seat: number): number {
    const own = this.players.get(seat);
    return own ? Math.floor(this.holdsOf(own, seat) + 1e-9) + this.comes(seat) : 0;
  }
  leave(seat: number): number {
    const own = this.players.get(seat);
    if (!own) return 0;
    const comes = this.comes(seat);
    const rest = this.later.filter((o) => o.paid.seat !== seat);
    this.later.splice(0, this.later.length, ...rest);
    const much = this.fairly(this.holdsOf(own, seat));
    this.players.delete(seat);
    this.gone(seat, own);
    this.house.gives(much);
    if (this.players.size === 0) {
      [this.opened, this.eyes, this.holds, this.outside, this.judge] = [[], [], false, null, null];
      this.clears();
    }
    return much + comes;
  }

  protected common(seat: number, own: Sitter): Own<DomeBase> {
    const { eyes, outside, shown, opener, holds, opens, house } = this;
    return {
      ...{ game: "dice", phase: shown, turn: this.turn, judge: this.judge, n: this.n, opens },
      opened: this.lies,
      out: outside === null ? null : (eyes[outside] ?? null),
      ...{ stays: this.stays, mine: null, seat },
      next: shown === "open" && holds && opener === seat ? this.hidden.slice(0, opens) : null,
      ...{ left: this.hurries ? Math.max(0, this.left) : null, of: this.of },
      ...{ chips: house.chips, most: house.most, cap: capOf(house), before: [...this.before] },
      ...{ round: own.paid, won: own.won, bet: own.bet, gain: own.gain },
    };
  }
}

/** A chip that somebody puts down: on which field, or null when it is something else. */
export const fieldIn = (what: number, fields: number): number | null =>
  what >= FIELD && what < FIELD + fields ? what - FIELD : null;
