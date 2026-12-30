/**
 * "No Brakes" on the machines of an arcade: the cabinets, the racing seats and the motorbike. It is the game on the site
 * (`games/no-brakes`), with the same rules, out of `@games/road`. The drive itself runs on the page of who plays, because nobody can
 * steer a car over the wire. This takes the money, throws the seed, keeps the record, and looks whether a score can be true. Pure.
 */
import { mostPoints } from "@games/road";
import type { Rng } from "../map/index";
import type { ThingName } from "../shops/kinds";
import type { Game, Own, Paid, View } from "./table";

/**
 * What they ask for: to begin, and that it is over. Before that come their points, two digits at a time, from `DIGITS` on. They do
 * not go along as `much`: that is always money, and leaves their pocket at once.
 */
export const [PLAY, DONE, DIGITS] = [0, 1, 100] as const;
const [PAIR, MOST] = [100, 999_999] as const;
/** All that a page has to ask for, one after the other, when a drive is over with so many points. */
export function endsWith(points: number): number[] {
  const n = Math.max(0, Math.min(MOST, Math.floor(points)));
  const pairs = [Math.floor(n / PAIR ** 2), Math.floor(n / PAIR) % PAIR, n % PAIR];
  return [...pairs.map((pair) => DIGITS + pair), DONE];
}
export const PRICE = 2;
/** What a record pays, once for every machine. */
export const RECORD = 75;
/** The record that stands there in the morning, and how much more it can be. A beginner drives about 1,200 points, a good one 5,000. */
const [LEAST, MORE] = [3000, 3000] as const;
/** Seconds after which nobody comes back any more, and that their clock may be ahead of ours. */
const [LOST, AHEAD] = [400, 1.5] as const;

/** On which kind of machine it is. */
export type Machine = "cabinet" | "seat" | "seats" | "bike";
export const machineOf = (thing: ThingName): Machine =>
  thing === "racers" ? "seats" : thing === "racer" ? "seat" : thing === "moto" ? "bike" : "cabinet";

export interface BrakesView extends View {
  game: "brakes";
  machine: Machine;
  /** Every machine has a street and a car of its own: a number from 0 to 999, see `designer/brakes/look.ts`. And which seat this is. */
  look: number;
  seat: number;
  price: number;
  /** Goes up with every play, and which road this one is. */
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
  phase: BrakesView["phase"];
  time: number;
  /** The digits that came in so far. */
  said: number;
  score: number | null;
  paid: number;
}

export class Brakes implements Game {
  private readonly look: number;
  /** Somebody of the arcade set it, and nobody believes that. */
  private best: number;
  private beaten = false;
  private readonly seats = new Map<number, Seat>();
  /** What still has to be handed over. */
  private readonly due: Paid[] = [];
  constructor(
    private readonly machine: Machine,
    private readonly rng: Rng,
  ) {
    this.look = rng.int(1000);
    this.best = Math.round((LEAST + rng.next() * MORE) / 10) * 10;
  }

  private at(seat: number): Seat {
    const old = this.seats.get(seat);
    if (old) return old;
    const one: Seat = { round: 0, seed: 0, phase: "idle", time: 0, said: 0, score: null, paid: 0 };
    this.seats.set(seat, one);
    return one;
  }
  sit(seat: number) {
    Object.assign(this.at(seat), { phase: "idle", score: null, paid: 0 });
  }
  ask(seat: number, what: number, much: number, cash: number): number {
    const s = this.at(seat);
    if (what === PLAY) {
      if (s.phase === "on" || much !== PRICE || cash < PRICE) return 0;
      const seed = 1 + this.rng.int(0x7ffffffe);
      Object.assign(s, { phase: "on", time: 0, said: 0, score: null, paid: 0, seed });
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
    const score = Math.min(s.said, Math.floor(mostPoints(s.time + AHEAD)));
    Object.assign(s, { phase: "idle", score });
    if (score <= this.best) return;
    // They pay for that once. After that it is only about who has it.
    if (!this.beaten) {
      s.paid = RECORD;
      this.due.push({ seat, much: RECORD, bet: PRICE });
    }
    [this.best, this.beaten] = [score, true];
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
  view(seat: number): Own<BrakesView> {
    const { round, seed, phase, score, paid } = this.at(seat);
    const { machine, look, best, beaten } = this;
    return {
      ...{ game: "brakes", machine, look, seat, price: PRICE, best, beaten },
      ...{ round, seed, phase, score, paid },
    };
  }
}
