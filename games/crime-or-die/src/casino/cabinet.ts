/**
 * A machine with a game of skill in it: what it costs, the record that stands on it, and what somebody wins. The game itself runs
 * on the page of who plays (`lanes.ts`, `popups.ts`), because nobody can steer a car over the wire. This looks whether the score
 * that comes back can be true. Pure.
 */
import { Rng } from "../map/index";
import { mostAfter } from "./lanes";
import { allOf, PLAYS, popsOf } from "./popups";
import { type BagName, drawPrize } from "./prizes";
import type { Game, Own, Paid, View } from "./table";

export type Kind = "lanes" | "hammer" | "cans";
/** What they ask for: to begin. And from `SCORE` on what they had, in steps of so many points. */
export const [PLAY, SCORE] = [0, 1] as const;
export const POINTS = 10;
const MOST = 254;
export const PRICE = 2;
/** What a record pays, once for every machine, and the points for which something falls out of the others. */
export const RECORD = 75;
export const GOAL = 250;
/** Seconds after which nobody comes back any more. */
const LOST = 400;

export interface CabinetView extends View {
  game: "cabinet";
  what: Kind;
  price: number;
  /** Goes up with every play, and what this one begins with. */
  round: number;
  seed: number;
  phase: "idle" | "on";
  /** The record that stands there, and whether somebody who plays set it. */
  best: number;
  beaten: boolean;
  /** Their last score, or null, what that paid, and what fell out. */
  score: number | null;
  paid: number;
  got: number | null;
}
interface Seat {
  round: number;
  seed: number;
  phase: CabinetView["phase"];
  time: number;
  score: number | null;
  paid: number;
  got: number | null;
}

export class Cabinet implements Game {
  /** Somebody of the arcade set it, and nobody believes that. */
  private best: number;
  private beaten = false;
  private readonly seats = new Map<number, Seat>();
  /** What still has to be handed over. */
  private readonly due: Paid[] = [];
  constructor(
    private readonly what: Kind,
    private readonly bag: BagName,
    private readonly rng: Rng,
  ) {
    const part = rng.next();
    this.best = Math.round((what === "lanes" ? 650 + part * 700 : 280 + part * 120) / 10) * 10;
  }

  private at(seat: number): Seat {
    const old = this.seats.get(seat);
    if (old) return old;
    const one: Seat = {
      ...{ round: 0, seed: 0, phase: "idle", time: 0 },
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
      Object.assign(s, { phase: "on", time: 0, score: null, paid: 0, got: null, seed });
      s.round++;
      return PRICE;
    }
    if (s.phase === "on") this.ends(seat, s, Math.min(MOST, what - SCORE) * POINTS);
    return 0;
  }
  private ends(seat: number, s: Seat, said: number) {
    const { what, rng } = this;
    const score = Math.min(said, this.most(s));
    Object.assign(s, { phase: "idle", score });
    if (score > this.best) {
      // They pay for that once. After that it is only about who has it.
      if (!this.beaten) s.paid = RECORD;
      [this.best, this.beaten] = [score, true];
      if (s.paid > 0) this.due.push({ seat, much: s.paid, bet: PRICE });
    }
    if (what === "lanes" || score < GOAL) return;
    s.got = drawPrize(rng, this.bag);
    this.due.push({ seat, much: 0, bet: PRICE, prize: s.got });
  }
  /** The most that they can have by now. */
  private most({ time, seed }: Seat): number {
    if (this.what === "lanes") return Math.floor(mostAfter(time) / POINTS) * POINTS;
    // Nobody is ready before it is over.
    return time < PLAYS - 1.5 ? 0 : allOf(popsOf(gameDice(seed)));
  }
  step(dt: number): Paid[] {
    for (const s of this.seats.values()) {
      if (s.phase !== "on") continue;
      s.time += dt;
      if (s.time > LOST) s.phase = "idle";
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
  view(seat: number): Own<CabinetView> {
    const { round, seed, phase, score, paid, got } = this.at(seat);
    const { what, best, beaten } = this;
    const now = { round, seed, phase, score, paid, got };
    return { game: "cabinet", what, price: PRICE, best, beaten, ...now };
  }
}
/** The dice of one play: the same on the page and here. */
export const gameDice = (seed: number): Rng => new Rng(seed, 17);
