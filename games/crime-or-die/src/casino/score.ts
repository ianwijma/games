/**
 * A machine of an arcade where somebody plays for points, against the record that stands on it. The game itself runs on the page of
 * who plays, because nobody can steer a car or swing a hammer over the wire. This takes the money, throws the seed, keeps the record,
 * and looks whether a score can be true. Pure.
 */
import type { Rng } from "../map/index";
import { type BagName, drawPrize } from "./prizes";
import type { Game, Own, Paid, TableView } from "./table";

/**
 * What they ask for: to begin, and that it is over. Before that come their points, two digits at a time, from `DIGITS` on. They do
 * not go along as `much`: that is always money, and leaves their pocket at once.
 */
export const [PLAY, DONE, DIGITS] = [0, 1, 100] as const;
const [PAIR, MOST] = [100, 999_999] as const;
/** All that a page has to ask for, one after the other, when it is over with so many points. */
export function endsWith(points: number): number[] {
  const n = Math.max(0, Math.min(MOST, Math.floor(points)));
  const pairs = [Math.floor(n / PAIR ** 2), Math.floor(n / PAIR) % PAIR, n % PAIR];
  return [...pairs.map((pair) => DIGITS + pair), DONE];
}
export const PRICE = 2;
/** What a record pays, once for every machine. */
export const RECORD = 75;
/** `lasts`, when a game does not say so itself, and the seconds that their clock may be ahead of ours. */
const [LOST, AHEAD] = [400, 1.5] as const;

/** What a page hears of every machine like this. */
export interface ScoreView {
  price: number;
  /** Goes up with every play, and what this one begins with. */
  round: number;
  seed: number;
  phase: "idle" | "on";
  /** The record that stands there, and whether somebody who plays set it. */
  best: number;
  beaten: boolean;
  /** Their last score, or null, and what that paid. */
  score: number | null;
  paid: number;
}
interface Seat {
  round: number;
  seed: number;
  phase: ScoreView["phase"];
  time: number;
  /** The digits that came in so far. */
  said: number;
  score: number | null;
  paid: number;
  got: number | null;
}
export interface Rules {
  /** The record that stands there in the morning, and how much more it can be. Somebody of the arcade set it. */
  record: readonly [least: number, more: number];
  /** More points than anybody can have after so many seconds. */
  most: (seconds: number) => number;
  /** Seconds after which nobody comes back any more. */
  lasts?: number;
  /** From so many points on something falls out, and what that can be. */
  prize?: { goal: number; bag: BagName };
}

export abstract class ScoreGame implements Game {
  private best: number;
  private beaten = false;
  private readonly seats = new Map<number, Seat>();
  /** What still has to be handed over. */
  private readonly due: Paid[] = [];
  constructor(
    protected readonly rng: Rng,
    private readonly rules: Rules,
  ) {
    const [least, more] = rules.record;
    this.best = Math.round((least + rng.next() * more) / 10) * 10;
  }
  abstract view(seat: number): Own<TableView>;

  private at(seat: number): Seat {
    const old = this.seats.get(seat);
    if (old) return old;
    const one: Seat = {
      ...{ round: 0, seed: 0, phase: "idle", time: 0, said: 0 },
      ...{ score: null, paid: 0, got: null },
    };
    this.seats.set(seat, one);
    return one;
  }
  sit(seat: number) {
    Object.assign(this.at(seat), { phase: "idle", score: null, paid: 0, got: null });
  }
  ask(seat: number, what: number, much: number, cash: number): number {
    const s = this.at(seat);
    if (what === PLAY) {
      if (s.phase === "on" || much !== PRICE || cash < PRICE) return 0;
      const seed = 1 + this.rng.int(0x7ffffffe);
      Object.assign(s, { phase: "on", time: 0, said: 0, score: null, paid: 0, got: null, seed });
      s.round++;
      return PRICE;
    }
    if (s.phase !== "on") return 0;
    if (what >= DIGITS && what < DIGITS + PAIR) {
      s.said = Math.min(MOST, s.said * PAIR + what - DIGITS);
    } else if (what === DONE) this.ends(seat, s);
    return 0;
  }
  private ends(seat: number, s: Seat) {
    const { most, prize } = this.rules;
    const score = Math.min(s.said, Math.floor(most(s.time + AHEAD)));
    Object.assign(s, { phase: "idle", score });
    if (score > this.best) {
      // They pay for that once. After that it is only about who has it.
      if (!this.beaten) {
        s.paid = RECORD;
        this.due.push({ seat, much: RECORD, bet: PRICE });
      }
      [this.best, this.beaten] = [score, true];
    }
    if (!prize || score < prize.goal) return;
    s.got = drawPrize(this.rng, prize.bag);
    this.due.push({ seat, much: 0, bet: PRICE, prize: s.got });
  }
  step(dt: number): Paid[] {
    for (const s of this.seats.values()) {
      if (s.phase !== "on") continue;
      s.time += dt;
      if (s.time > (this.rules.lasts ?? LOST)) s.phase = "idle";
    }
    return this.due.splice(0);
  }
  owed(): number {
    return 0;
  }
  leave(seat: number): number {
    this.at(seat).phase = "idle";
    return 0;
  }
  /** The coins in it. */
  get worth(): number {
    return 45;
  }
  /** How it stands for this seat. */
  protected stands(seat: number): ScoreView {
    const { round, seed, phase, score, paid } = this.at(seat);
    const { best, beaten } = this;
    return { price: PRICE, best, beaten, round, seed, phase, score, paid };
  }
  /** What fell out for this seat, as a place in `PRIZES`, or null. */
  protected fell(seat: number): number | null {
    return this.at(seat).got;
  }
}
