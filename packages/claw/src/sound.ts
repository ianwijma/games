/** What a claw machine sounds like: soft toys, a steel claw and its motor. All made in code, and no noise in it. */
import { createDesk, type Heard as HeardOf, type Note, type Tones } from "@games/stage";
import type { Box, Knock } from "./engine";

export interface Voice {
  /** A soft toy on another one, or on the floor. */
  plush: Tones;
  /** A toy that is not soft: a rubber ball, or gold. */
  hard: Tones;
  glass: Tones;
  /** The claw on anything. */
  claw: Tones;
}

export const VOICE: Voice = {
  plush: {
    tones: [
      [96, 0.8, 0.04],
      [173, 0.35, 0.026],
      [290, 0.1, 0.014],
    ],
    tick: [0.05, 0.006, 0.95],
  },
  hard: {
    tones: [
      [212, 0.6, 0.055],
      [437, 0.28, 0.034],
      [905, 0.08, 0.016],
    ],
    tick: [0.04, 0.003, 0.8],
  },
  glass: {
    tones: [
      [530, 0.5, 0.03],
      [1290, 0.2, 0.018],
      [2210, 0.06, 0.01],
    ],
    tick: [0.03, 0.002, 0.7],
  },
  claw: {
    tones: [
      [1180, 0.32, 0.09],
      [2470, 0.22, 0.06],
      [3910, 0.1, 0.035],
      [410, 0.3, 0.03],
    ],
    tick: [0.05, 0.002, 0.4],
  },
};

export type Struck = keyof Voice;
export type Heard = HeardOf<Struck>;

/** Hits in one step. More than that is only louder. */
const A_STEP = 3;

/** Out of all hits: the few that an ear would pick out. `isHard`: this kind of toy is not soft. */
export function pickHits(
  knocks: readonly Knock[],
  room: number,
  isHard: (kind: number) => boolean,
): Heard[] {
  return knocks
    .map(({ speed, kind, on, x }): Heard => {
      const what =
        on === "claw" || kind === null
          ? "claw"
          : on === "glass"
            ? "glass"
            : isHard(kind)
              ? "hard"
              : "plush";
      // The claw comes down at 28 cm/s, and a toy from above at 340.
      const loud = what === "claw" ? (speed - 12) / 45 : (speed - 14) / 260;
      const most = what === "claw" ? 0.4 : 1;
      return { what, loud: Math.min(1, Math.max(0, loud)) ** 0.8 * most, x };
    })
    .filter((hit) => hit.loud > 0.02)
    .sort((a, b) => b.loud - a.loud)
    .slice(0, Math.max(0, Math.min(A_STEP, room)));
}

export interface Sound {
  /** From a tap or a key: a browser only lets sound begin there. Call it on every one. */
  tap(): void;
  /** Whether it may be heard. */
  on: boolean;
  /** After every step: what hit what, and the motor. */
  step(box: Pick<Box, "knocks" | "phase" | "since">, speed: { rail: number; rope: number }): void;
  notes(notes: readonly Note[]): void;
  dispose(): void;
}

/** The fingers snap shut, and open again. */
const SHUT: readonly Note[] = [
  { hz: 392, seconds: 0.05, loud: 0.1 },
  { hz: 262, after: 0.04, seconds: 0.07, loud: 0.1 },
];
const OPEN: readonly Note[] = [
  { hz: 262, seconds: 0.05, loud: 0.09 },
  { hz: 392, after: 0.04, seconds: 0.06, loud: 0.09 },
];

export function createSound(options: {
  isHard: (kind: number) => boolean;
  voice?: Voice;
  volume?: number;
  makeContext?: () => AudioContext;
}): Sound {
  const { isHard, voice = VOICE, ...rest } = options;
  const desk = createDesk<Struck>({ ...rest, voices: { ...voice }, wide: 40 });
  return {
    tap: desk.tap,
    get on() {
      return desk.on;
    },
    set on(next) {
      desk.on = next;
    },
    step({ knocks, phase, since }, { rail, rope }) {
      if (knocks.length > 0) desk.hits((room) => pickHits(knocks, room, isHard));
      // The rail hums low, and the winch higher when it lifts than when it lets go.
      const [going, winch] = [Math.min(1, rail / 24), Math.min(1, Math.abs(rope) / 24)];
      const hz = winch > 0.02 ? (rope < 0 ? 118 : 88) + 26 * winch : 66 + 28 * going;
      desk.hum(hz, Math.max(going * 0.07, winch * 0.085));
      if (phase === "shut" && since === 12) desk.notes(SHUT);
      if (phase === "open" && since === 18) desk.notes(OPEN);
    },
    notes: desk.notes,
    dispose: desk.dispose,
  };
}
