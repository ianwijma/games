/** The lamps under the header: one runs along them while you play, and they all blink when you win. */
import { BULBS } from "./look";

/** Steps that they blink. */
const BLINK = 110;

export interface Lights {
  /** How much every lamp is on. */
  readonly all: readonly number[];
  /** You won something. */
  win(): void;
  /** After every step. `busy`: the claw is at work. */
  step(busy: boolean): void;
}

export function createLights(): Lights {
  const all = Array.from({ length: BULBS }, () => 0);
  let [steps, won] = [0, 0];
  return {
    all,
    win() {
      won = BLINK;
    },
    step(busy) {
      steps += busy ? 2.2 : 1;
      if (won > 0) won--;
      const middle = (BULBS - 1) / 2;
      // From the middle to both sides and back, softly.
      const at = middle * (0.5 - 0.5 * Math.cos((steps / 60) * Math.PI * 0.5));
      for (let i = 0; i < BULBS; i++) {
        const far = Math.abs(Math.abs(i - middle) - at);
        const run = 0.35 + 0.65 * Math.max(0, 1 - far / 1.6);
        const blink = (Math.floor(won / 9) + i) % 2 === 0 ? 1 : 0.15;
        const want = won > 0 ? blink : run;
        // A lamp does not go on or off at once.
        all[i] = (all[i] as number) + (want - (all[i] as number)) * 0.35;
      }
    },
  };
}
