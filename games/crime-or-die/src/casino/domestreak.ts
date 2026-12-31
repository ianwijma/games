/**
 * Streak: three dice in a slot hall. Is it higher or lower than the last one? With every right guess your bet grows, and one wrong guess
 * takes it. Say it at once for a lot, or see a die or two first for less.
 *
 * It grows by exactly as much as the guess was unlikely at the moment that you made it, so the house keeps nothing. As high as the last
 * one counts for both. Pure.
 */
import { guessPart, isRight } from "@games/tumble/sicbo";
import { AGAIN, FIELD, GO, UNDO } from "./board";
import {
  BETS,
  CHOOSES,
  capOf,
  type DomeBase,
  type DomePhase,
  DomeTable,
  HIGHER,
  LOWER,
  SHAKES,
  SHOWN,
  type Sitter,
  sitter,
  sum,
  TAKE,
  WAIT,
} from "./dome";
import type { Own } from "./table";

interface Guess {
  up: boolean;
  /** How many dice were open. */
  at: number;
  /** What they have when it is right. */
  to: number;
}
interface Runner extends Sitter {
  /** What they put down for a new run, chip by chip. */
  laid: number[];
  /** What they have on it now, to the last part of a cent. 0: they are off. And what it cost them. */
  pot: number;
  put: number;
  guess: Guess | null;
  /** They want to see a die first. */
  waits: boolean;
  /** So many right ones after each other. */
  run: number;
  last: number;
}
export interface StreakView extends DomeBase {
  way: "streak";
  /** They can still change something. */
  asks: boolean;
  /** It has to be higher or lower than this. */
  than: number;
  pot: number;
  laid: number;
  put: number;
  guess: Guess | null;
  waits: boolean;
  run: number;
  ready: boolean;
  again: number;
  others: {
    seat: number;
    pot: number;
    /** What they say, once everybody has said it. */
    up: boolean | null;
    ready: boolean;
    run: number;
    gain: number;
  }[];
}

/** What this is after a guess that is right. Null: it cannot be, or there is not so much in the safe. */
export function growsTo(
  { pot, than, opened, cap }: Pick<StreakView, "pot" | "than" | "opened" | "cap">,
  up: boolean,
): number | null {
  const part = guessPart(up, than, opened);
  const to = part > 0 ? pot / part : Number.POSITIVE_INFINITY;
  return to <= cap + 1e-6 ? to : null;
}

export class Streak extends DomeTable<Runner> {
  protected phase: DomePhase = "bet";
  protected joins(): Runner {
    return {
      ...{ ...sitter(), laid: [], pot: 0, put: 0, guess: null, waits: false, run: 0, last: 0 },
    };
  }
  /** What came the last time. Whoever sits down first finds one as well. */
  private last = this.die() + this.die() + this.die();
  /** What it has to be higher or lower than. While a new one comes to light that is the one before it. */
  private than = this.last;
  private get all(): Runner[] {
    return [...this.players.values()];
  }
  /** Those who are on. */
  private get on(): number[] {
    return this.seats.filter((s) => (this.players.get(s)?.pot ?? 0) > 0);
  }

  // --- A round ---

  protected clears() {
    this.asksToBet();
  }
  private asksToBet() {
    for (const p of this.players.values()) Object.assign(p, { ready: false, guess: null });
    this.than = this.last;
    this.phase = "bet";
    this.clock(BETS);
  }
  protected get free() {
    if (this.phase === "bet") {
      return this.all.some((p) => p.pot > 0 || p.laid.length > 0) ? "shake" : null;
    }
    // Without a word they see one more die first. After two of them they have to say it.
    if (this.phase !== "guess") return null;
    return this.opened.length < 2 || this.all.some((p) => p.guess) ? "open" : null;
  }
  protected locks() {
    if (this.phase !== "bet") return;
    for (const p of this.players.values()) {
      const more = sum(p.laid);
      if (more === 0) continue;
      this.house.gets(more);
      Object.assign(p, { pot: more, put: more, last: more, laid: [], run: 0 });
    }
  }
  protected hasShaken() {
    this.asksToGuess(CHOOSES + SHOWN);
  }
  private asksToGuess(seconds: number) {
    for (const p of this.players.values()) {
      [p.waits, p.ready] = [false, p.pot === 0 || p.guess !== null];
    }
    // Everybody has said it: then it only has to be opened.
    if (this.all.every((p) => p.ready)) this.asksToOpen();
    else {
      this.phase = "guess";
      this.clock(seconds);
    }
  }
  protected hasLifted() {
    if (this.opened.length < 3) return;
    const total = sum(this.opened);
    this.last = total;
    for (const [seat, p] of this.players) {
      const { guess, put } = p;
      if (p.pot === 0 || !guess) continue;
      if (!isRight(guess.up, this.than, total)) {
        this.loses(p, put);
        Object.assign(p, { pot: 0, put: 0, run: 0 });
        continue;
      }
      Object.assign(p, { gain: Math.round(guess.to - p.pot), pot: guess.to, run: p.run + 1 });
      // Another guess could bring more than there is: then it is over for them, and what they have is theirs.
      if (p.pot * 2 > capOf(this.house)) this.takes(seat, p, this.until(seat));
    }
  }
  protected goesOn() {
    if (this.opened.length < 3) this.asksToGuess(CHOOSES);
    else this.asksToBet();
  }

  // --- The clock ---

  protected get hurries(): boolean {
    if (this.alone || this.phase === "told") return false;
    return this.phase !== "bet" || this.all.some((p) => p.pot > 0 || p.laid.length > 0);
  }
  protected runs(late: boolean) {
    const { phase } = this;
    if (phase === "shake" && late) this.shakes();
    else if (phase === "open" && late) this.lifts();
    else if (this.alone) return;
    else if (phase === "bet") {
      const plays = this.all.filter((p) => p.pot > 0 || p.laid.length > 0);
      // Whoever has nothing on it can also just look.
      if (plays.length === 0 || !(late || this.all.every((p) => p.ready))) return;
      // Who does not say that they go on has their money: nobody loses it while they are away.
      for (const [seat, p] of this.players) if (p.pot > 0 && !p.ready) this.takes(seat, p);
      this.locks();
      if (this.on.length === 0) return this.asksToBet();
      this.turn = this.after(this.turn, this.on);
      this.phase = "shake";
      this.clock(SHAKES);
    } else if (phase === "guess" && (late || this.all.every((p) => p.ready))) {
      for (const p of this.all) if (p.pot > 0 && !p.ready) this.plainly(p);
      this.asksToOpen();
    }
  }
  /** For who does not say anything: first a die, and at the end what is the most likely. */
  private plainly(p: Runner) {
    const { opened, than } = this;
    if (opened.length < 2) p.waits = true;
    else this.guesses(p, guessPart(true, than, opened) >= 0.5);
  }

  // --- What somebody wants ---

  protected does(seat: number, what: number, much: number, cash: number): number {
    const p = this.players.get(seat) as Runner;
    if (this.phase === "guess") {
      if (p.pot === 0 || (p.guess && p.guess.at < this.opened.length)) return 0;
      if (what === HIGHER || what === LOWER) p.ready = this.guesses(p, what === HIGHER) || p.ready;
      else if (what === WAIT && this.opened.length < 2) {
        Object.assign(p, { guess: null, waits: true, ready: true });
      }
      return 0;
    }
    if (this.phase !== "bet") return 0;
    if (what === TAKE) {
      if (p.pot > 0) this.takes(seat, p);
      return 0;
    }
    if (what === GO) {
      p.ready = true;
      return 0;
    }
    if (what === UNDO) {
      p.ready = false;
      return -(p.laid.pop() ?? 0);
    }
    // Only for a new run: what is on it grows by itself.
    if (p.pot > 0) return 0;
    const chip = what === FIELD && this.house.chips.includes(much);
    const again = what === AGAIN && p.laid.length === 0 && much > 0 && much === p.last;
    const fits = much <= cash && sum(p.laid) + much <= this.house.most;
    if (!(chip || again) || !fits) return 0;
    if (!this.hurries) this.clock(BETS);
    p.laid.push(much);
    Object.assign(p, { ready: false, won: 0, bet: 0, gain: 0 });
    return much;
  }
  private guesses(p: Runner, up: boolean): boolean {
    const { than, opened } = this;
    const to = growsTo({ pot: p.pot, than, opened, cap: capOf(this.house) }, up);
    if (to === null) return false;
    Object.assign(p, { guess: { up, at: opened.length, to }, waits: false });
    return true;
  }
  private takes(seat: number, p: Runner, after = 0) {
    this.pays(seat, p, this.fairly(p.pot), p.put, after);
    Object.assign(p, { pot: 0, put: 0, run: 0, guess: null, ready: false });
  }

  // --- Walking away ---

  protected holdsOf(p: Runner): number {
    const { guess, pot } = p;
    // A guess that is on its way is worth as much as it is likely.
    const goes = guess !== null && this.opened.length < 3;
    const now = goes ? guess.to * guessPart(guess.up, this.than, this.known) : pot;
    return now + sum(p.laid);
  }
  protected gone(seat: number, p: Runner) {
    this.house.gets(sum(p.laid));
    if (this.players.size === 0) return;
    const { phase } = this;
    if (phase !== "bet" && phase !== "told" && this.on.length === 0) {
      // Nobody has anything on it any more, so nobody has to see it.
      this.opened = [];
      this.holds = false;
      this.asksToBet();
    } else if (this.turn === seat) {
      this.turn = this.after(seat, this.on.length > 0 ? this.on : this.seats);
      this.holds = false;
      if (phase === "shake" || phase === "open") this.clock(SHAKES);
    }
  }

  view(seat: number): Own<StreakView> {
    const own = this.players.get(seat) ?? this.joins();
    const { phase, than } = this;
    const { guess, waits, run, ready, last } = own;
    const laid = sum(own.laid);
    const fresh = phase === "bet" && own.pot === 0 && laid === 0;
    const again = fresh && last <= this.house.most ? last : 0;
    return {
      ...this.common(seat, own),
      ...{ way: "streak", asks: phase === "bet" || phase === "guess", than },
      ...{ pot: own.pot + laid, laid, put: own.put + laid, guess, waits, run, ready, again },
      others: this.seats
        .filter((s) => s !== seat)
        .map((s) => {
          const p = this.players.get(s) as Runner;
          const fixed = p.guess && (phase !== "guess" || p.guess.at < this.opened.length);
          return {
            ...{ seat: s, pot: p.pot + sum(p.laid), up: fixed ? (p.guess?.up ?? null) : null },
            ...{ ready: p.ready, run: p.run, gain: p.gain },
          };
        }),
    };
  }
}
