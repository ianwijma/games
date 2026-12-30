/** Which lamps are on: what the rules say, and a little time in between, because a lamp glows. */
import { LAMPS, type Side } from "@games/chip-pusher";
import { FLAP_LAMPS, LAMP } from "./cabinet";
import { METER, TOWER } from "./game";

/** Steps in which a lamp is almost all the way on or off. */
const GLOW = 7;
/** Steps that all lamps are on before the card comes, and that they need to run down. */
export const FULL = 36;
export const RUN = 48;

export interface Lights {
  /** After every step. */
  step(now: {
    /** Lamps of the half moon that are on: 3.5 is three, and one that is half on. */
    lit: number;
    /** All of them are on, since so many steps, and the card comes from this side. Null when not. */
    full: { steps: number; from: Side } | null;
    lane: number | null;
    /** Cards that count for the next tower. */
    cards?: number;
    /** How long the side flaps still stay closed: 1 is all of it, 0 is open. */
    flaps?: number;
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
    step({ lit, full, lane, cards = 0, flaps = 0 }) {
      steps++;
      for (let i = 0; i < TOWER.cards; i++) to(LAMP.tower + i, i < cards ? 1 : 0);
      for (let i = 0; i < FLAP_LAMPS; i++)
        to(LAMP.flaps + i, Math.max(0, Math.min(1, flaps * FLAP_LAMPS - i)));
      // The light runs along the moon to the side where the card comes from.
      const out = full === null ? 0 : ((full.steps - FULL) / RUN) * METER;
      // One that needs more chips is on for a part, so every chip shows.
      for (let i = 0; i < METER; i++) {
        const isOut = (full?.from === "left" ? METER - 1 - i : i) < out;
        to(LAMP.meter + i, isOut ? 0 : Math.max(0, Math.min(1, lit - i)));
      }
      to(LAMP.card, full === null ? 0 : 1);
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
