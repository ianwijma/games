/**
 * Leather on brass, after recordings of real wheels. Every peg is heard twice: a bright tap when it hits the leather, that
 * gets softer when the wheel slows down, and a dull thump when the leather slips off it, that is always as loud. So at the
 * end only the thumps are left. Pure.
 */
import type { Heard, Tones } from "@games/stage";
import type { Tick } from "./turn";

export const TICKS: Record<Tick["what"], Tones> = {
  tap: {
    tones: [
      [310, 0.75, 0.007],
      [900, 0.6, 0.004],
      [1120, 0.55, 0.004],
      [2720, 0.6, 0.003],
      [4300, 0.45, 0.0025],
      [9100, 0.2, 0.0015],
    ],
    tick: [0.7, 0.0016, 0.08],
  },
  slip: {
    tones: [
      [165, 0.6, 0.014],
      [285, 1, 0.012],
      [430, 0.6, 0.009],
      [960, 0.22, 0.005],
      [1500, 0.1, 0.004],
    ],
    tick: [0.22, 0.003, 0.7],
  },
};

/** How loud a tick is, from 0 to 1. Measured: a tap twice as fast is some three times as loud. */
export function loudOf({ what, speed }: Tick): number {
  return what === "slip" ? 0.42 : Math.min(0.75, 0.035 + 0.7 * (speed / 14) ** 1.6);
}
/** What the speaker of the stage wants to know. No two are quite the same. */
export const heardOf = (tick: Tick): Heard<Tick["what"]> => ({
  ...{ what: tick.what, loud: loudOf(tick), x: 0 },
  pitch: 0.97 + ((((tick.peg * 37) % 11) + 11) % 11) * 0.006,
});
