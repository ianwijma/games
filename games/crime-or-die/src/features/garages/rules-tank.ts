/**
 * The tank with nitro of one car of the team (rows 71 and 148): it burns until it is empty, and then it fills up by itself. How long a
 * burst lasts, and what it does to a car: `play/tuning.ts`. Only the rules: no screen and no town.
 */
import { burstOf, type Tune } from "../../play/tuning";

/** Seconds after a burst until the tank is full again. */
export const FILLS = 18;

/** The tank of one car. A burst always runs until it is empty: then it fills up by itself. */
export class Tank {
  /** Seconds of the burst that are left. */
  left = 0;
  /** Seconds until there can be another one. */
  wait = 0;

  /** Lets go. False: there is none, or it is not full yet. */
  burst(tune: Tune): boolean {
    const long = burstOf(tune);
    if (long === 0 || this.left > 0 || this.wait > 0) return false;
    [this.left, this.wait] = [long, FILLS];
    return true;
  }
  /** Whoever brakes in the middle of it wants to stop. */
  stop() {
    this.left = 0;
  }
  step(dt: number) {
    if (this.left > 0) this.left = Math.max(0, this.left - dt);
    else if (this.wait > 0) this.wait = Math.max(0, this.wait - dt);
  }
  /** How full it is, from 0 to 1. While it burns that is what is left of the burst. */
  full(tune: Tune): number {
    const long = burstOf(tune);
    if (long === 0) return 0;
    return this.left > 0 ? this.left / long : 1 - this.wait / FILLS;
  }
}
