/** What a table sounds like: which hits are heard, and as what. The sound itself is made by the stage. */
import { createDesk, type Heard as HeardOf, type Note, type Tones } from "@games/stage";
import type { Knock } from "./engine";

export { type Note, ring, type Tones } from "@games/stage";

/** How the pieces of a game sound when they hit each other, a floor of the machine, a wall or a pin. */
export interface Voice {
  piece: Tones;
  floor: Tones;
  wall: Tones;
  card: Tones;
  pin: Tones;
}

const FELT: Tones = {
  tones: [
    [190, 0.5, 0.03],
    [410, 0.25, 0.018],
  ],
  tick: [0.4, 0.012, 0.85],
};
const WOOD: Tones = {
  tones: [
    [620, 0.4, 0.028],
    [1370, 0.3, 0.018],
    [2300, 0.12, 0.012],
  ],
  tick: [0.3, 0.006, 0.5],
};
const CARD: Tones = { tones: [[260, 0.12, 0.02]], tick: [0.6, 0.035, 0.45] };
/** Thin steel in a wooden board: a small, clear tink. */
const PIN: Tones = {
  tones: [
    [2870, 0.4, 0.05],
    [4690, 0.24, 0.03],
    [7350, 0.12, 0.016],
    [540, 0.16, 0.02],
  ],
  tick: [0.2, 0.002, 0.3],
};

/** Casino chips: a dry click. */
export const CLAY: Voice = {
  piece: {
    tones: [
      [2350, 0.42, 0.016],
      [3820, 0.36, 0.011],
      [5900, 0.24, 0.007],
      [8700, 0.1, 0.004],
    ],
    tick: [0.3, 0.003, 0.15],
  },
  floor: FELT,
  wall: WOOD,
  card: CARD,
  pin: PIN,
};

/** Metal coins: they ring. */
export const COINS: Voice = {
  piece: {
    tones: [
      [4150, 0.3, 0.09],
      [6730, 0.26, 0.12],
      [9480, 0.18, 0.08],
      [12600, 0.08, 0.05],
    ],
    tick: [0.35, 0.002, 0.05],
  },
  floor: { tones: [[2900, 0.12, 0.03], ...FELT.tones], tick: [0.3, 0.006, 0.5] },
  wall: { tones: [[3300, 0.16, 0.04], ...WOOD.tones], tick: [0.3, 0.004, 0.3] },
  card: CARD,
  pin: PIN,
};

export type Struck = keyof Voice;
/** A hit that is worth hearing. */
export type Heard = HeardOf<Struck>;

/** Hits in one step. More than that is noise, and work for nothing. */
const A_STEP = 3;

/** Out of all hits: the few that an ear would pick out. `room`: how many more fit in this moment. */
export function pickHits(knocks: readonly Knock[], room: number): Heard[] {
  return knocks
    .map(({ speed, what, on, x }): Heard => {
      const struck: Struck =
        what === "card" || on === "card" ? "card" : on === "chip" ? "piece" : on;
      // A chip out of the slot comes down at about 130 cm/s.
      const loud = Math.min(1, Math.max(0, (speed - 10) / 130)) ** 1.3;
      return { what: struck, loud: loud * (struck === "piece" ? 1 : 0.8), x };
    })
    .filter((hit) => hit.loud > 0.015)
    .sort((a, b) => b.loud - a.loud)
    .slice(0, Math.max(0, Math.min(A_STEP, room)));
}

export interface Sound {
  /** From a tap or a key: a browser only lets sound begin there. Call it on every one. */
  tap(): void;
  /** Whether it may be heard. */
  on: boolean;
  /** After every step of the table. */
  hits(knocks: readonly Knock[]): void;
  notes(notes: readonly Note[]): void;
  dispose(): void;
}

export function createSound(
  options: { voice?: Voice; volume?: number; makeContext?: () => AudioContext } = {},
): Sound {
  const { voice = CLAY, ...rest } = options;
  const desk = createDesk<Struck>({ ...rest, voices: { ...voice } });
  return {
    tap: desk.tap,
    get on() {
      return desk.on;
    },
    set on(next) {
      desk.on = next;
    },
    hits(knocks) {
      if (knocks.length > 0) desk.hits((room) => pickHits(knocks, room));
    },
    notes: desk.notes,
    dispose: desk.dispose,
  };
}
