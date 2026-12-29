/** Which lamps are on: what the rules say, and a little time in between, because a lamp glows. */
import { LAMPS, type Side } from "@games/chip-pusher";
import { LAMP } from "./cabinet";
import { METER } from "./game";

/** Steps in which a lamp is almost all the way on or off. */
const GLOW = 7;
/** Steps that all lamps are on before the prize comes, and that they need to run down. */
export const FULL = 30;
export const RUN = 48;

export interface Lights {
  /** After every step. */
  step(now: {
    /** Lamps of the meter that are on: 3.5 is three, and one that is half on. */
    lit: number;
    /** Steps since the meter was full. Null when it is not. */
    full: number | null;
    lane: number | null;
  }): void;
  /** The lamp at this dispenser goes on for a while: something comes. */
  call(side: Side): void;
  /** For the drawer. */
  readonly all: readonly number[];
}

export function createLights(): Lights {
  const all: number[] = Array(LAMPS).fill(0);
  const called = { left: 0, right: 0 };
  let steps = 0;
  const to = (i: number, on: number) => {
    all[i] = (all[i] as number) + (on - (all[i] as number)) * (2.5 / GLOW);
  };
  return {
    step({ lit, full, lane }) {
      steps++;
      // They go out from the top, so the light runs down to the dispensers, where the prize comes from.
      const out = full === null ? 0 : ((full - FULL) / RUN) * METER;
      // One that needs more chips is on for a part, so every chip shows.
      for (let i = 0; i < METER; i++) {
        to(LAMP.meter + i, i < out ? 0 : Math.max(0, Math.min(1, lit - i)));
      }
      // The lane breathes, so you see that it is not one of the others.
      const breath = 0.8 + 0.2 * Math.sin(steps * 0.07);
      for (let i = LAMP.lane; i < LAMP.dispenser.left; i++)
        to(i, i - LAMP.lane === lane ? breath : 0);
      for (const side of ["left", "right"] as const) {
        called[side] = Math.max(0, called[side] - 1);
        to(LAMP.dispenser[side], called[side] > 0 ? 1 : 0);
      }
    },
    call(side) {
      called[side] = 75;
    },
    all,
  };
}
