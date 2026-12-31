/**
 * What paid lately and where, for who shows it: with the combo that it is a part of, and a jump with a car. What a combo is: `combo.ts`.
 * No screen.
 */
import { STEP } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import { CHAINS, type Gain } from "../combo";
import type { Loose } from "../loose";
import { Part } from "../part";

/** How many of the last things that paid are kept to show, and seconds in the air from which it was a jump. */
const [MOST_GAINS, LEAST_JUMP] = [8, 0.5];

export class Payouts extends Part {
  /** What damage brought them lately, and where: it floats up from there. The newest comes last. */
  readonly gained: (Gain & { x: number; y: number; at: number })[] = [];
  private chain: { times: number; until: number } | null = null;
  gains(gain: Gain, x: number, y: number) {
    const { now } = this.me.town;
    this.gained.push({ ...gain, x, y, at: now });
    if (this.gained.length > MOST_GAINS) this.gained.shift();
    this.chain = { times: gain.times, until: now + gain.left };
  }
  /** Their combo: how many times as much the next thing pays, and which part of the time for it is left. */
  get combo(): { times: number; part: number } | null {
    const { chain } = this;
    const left = chain ? chain.until - this.me.town.now : 0;
    if (!chain || left <= 0 || chain.times <= 1) return null;
    return { times: chain.times, part: left / CHAINS };
  }
  /** Seconds that their car is in the air. */
  private air = 0;
  /** A jump counts from the moment that no wheel touches anything until it lands (row 81). */
  leaps(car: Loose) {
    if (!isBoat(car) && this.me.town.floors.flies(car)) {
      this.air += STEP;
      return;
    }
    if (this.air >= LEAST_JUMP && car.damage < 100) this.me.town.jumped(this.me, this.air);
    this.air = 0;
  }
}
