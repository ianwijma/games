/**
 * Every effect sound as a patch (d139). Tones use the white keys, like the tunes, so an effect never
 * clashes with the music. Each has energy above 300 Hz: a phone speaker plays little below that.
 */
import type { Layer } from "./synth";

const C4 = 261.63;
const E4 = 329.63;
const F4 = 349.23;
const G4 = 392;
const A4 = 440;
const B4 = 493.88;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.26;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;

/** A soft beep: a square with its top taken off. */
const beep = (at: number, f0: number, dur: number, vol: number, f1 = f0): Layer => ({
  wave: "square",
  at,
  dur,
  f0,
  f1,
  vol,
  cut: 2400,
});
const bell = (at: number, f0: number, dur: number, vol: number): Layer => ({
  wave: "triangle",
  at,
  dur,
  f0,
  vol,
});
const hiss = (at: number, f0: number, dur: number, vol: number, f1 = f0, q = 0.8): Layer => ({
  wave: "noise",
  at,
  dur,
  f0,
  f1,
  vol,
  q,
});
const thud = (at: number, f0: number, dur: number, vol: number): Layer => ({
  wave: "triangle",
  at,
  dur,
  f0,
  f1: f0 * 0.4,
  vol,
});

export const EFFECTS = {
  // Game state
  dayPassed: [
    beep(0, C5, 0.16, 0.3),
    beep(0.14, E5, 0.16, 0.3),
    beep(0.28, G5, 0.16, 0.3),
    { ...beep(0.42, C6, 0.8, 0.3), hold: 0.15 },
    { ...bell(0.42, E5, 0.8, 0.35), hold: 0.15 },
    { ...bell(0.42, C5, 0.8, 0.35), hold: 0.15 },
  ],
  dayFailed: [
    beep(0, A4, 0.24, 0.32),
    beep(0.24, F4, 0.24, 0.32),
    { ...beep(0.48, E4, 0.75, 0.32), hold: 0.15 },
    { ...bell(0.48, B4, 0.75, 0.3), hold: 0.15 },
  ],
  gameOver: [
    { ...beep(0, A4, 0.34, 0.32), hold: 0.1 },
    { ...beep(0.32, G4, 0.34, 0.32), hold: 0.1 },
    { ...beep(0.64, F4, 0.34, 0.32), hold: 0.1 },
    { ...beep(0.96, E4, 1.3, 0.32), hold: 0.3 },
    { ...bell(0.96, C5, 1.3, 0.3), hold: 0.3 },
    { ...bell(0.96, A4, 1.3, 0.3), hold: 0.3 },
  ],
  newDay: [bell(0, G4, 0.3, 0.5), bell(0.15, C5, 0.3, 0.5), bell(0.3, E5, 0.7, 0.55)],
  prices: [hiss(0, 2200, 0.12, 0.35, 3600), bell(0.1, A5, 0.12, 0.3), bell(0.18, C6, 0.3, 0.3)],

  // Moving around
  step: [hiss(0, 900, 0.05, 0.5, 500), thud(0, 300, 0.05, 0.3)],
  bump: [thud(0, 420, 0.12, 0.6), hiss(0, 700, 0.05, 0.4, 400)],

  // Digging
  mineHit: [
    hiss(0, 2600, 0.05, 0.6, 1400),
    { wave: "triangle", dur: 0.13, f0: 1318.5, f1: 1240, vol: 0.35 },
    thud(0, 380, 0.09, 0.5),
  ],
  chopHit: [hiss(0, 1100, 0.07, 0.8, 600, 1.4), thud(0, 520, 0.1, 0.6)],
  treeFall: [
    hiss(0, 700, 0.35, 0.35, 1800, 2.5),
    { ...hiss(0.3, 2400, 0.55, 0.5, 700), attack: 0.08 },
    thud(0.62, 360, 0.25, 0.8),
  ],
  oreOut: [
    thud(0, 480, 0.12, 0.6),
    hiss(0.03, 1500, 0.2, 0.4, 600),
    beep(0.12, E4, 0.12, 0.22),
    beep(0.24, C4, 0.24, 0.22),
  ],

  // Trees (3B)
  plant: [
    hiss(0, 500, 0.12, 0.6, 900),
    thud(0.02, 380, 0.09, 0.4),
    bell(0.1, G4, 0.09, 0.3),
    bell(0.17, C5, 0.18, 0.3),
  ],
  treeGrown: [
    { ...hiss(0, 900, 0.5, 0.25, 2200), attack: 0.2 },
    bell(0.1, C5, 0.14, 0.35),
    bell(0.22, G5, 0.4, 0.35),
  ],

  // A label that asks for you: "Too much coal"
  jam: [beep(0, A4, 0.1, 0.25), beep(0.16, A4, 0.1, 0.25), beep(0.32, F4, 0.22, 0.25)],

  // Interacting
  craftDone: [bell(0, E5, 0.12, 0.5), bell(0.09, A5, 0.32, 0.5), hiss(0, 3000, 0.03, 0.3)],
  pickUp: [bell(0, G4, 0.08, 0.5), bell(0.05, D5, 0.13, 0.5)],
  moveItem: [hiss(0, 1600, 0.04, 0.5, 1000), bell(0, A4, 0.07, 0.4)],
  select: [bell(0, E5, 0.05, 0.45)],
  place: [thud(0, 460, 0.12, 0.8), hiss(0, 1400, 0.06, 0.5, 700), beep(0.03, G4, 0.07, 0.15)],
  turn: [hiss(0, 2000, 0.03, 0.5), hiss(0.06, 2600, 0.03, 0.5), bell(0.06, C5, 0.06, 0.3)],
  remove: [hiss(0, 800, 0.1, 0.5, 2000), beep(0.02, G4, 0.12, 0.2, C4)],
  refused: [beep(0, F4, 0.09, 0.3), beep(0.11, E4, 0.15, 0.3)],
  sell: [
    bell(0, B4, 0.07, 0.5),
    bell(0.07, E5, 0.4, 0.5),
    bell(0.07, B4 * 4, 0.12, 0.1),
    hiss(0, 4200, 0.05, 0.25),
  ],

  // Interface
  open: [hiss(0, 700, 0.1, 0.4, 1700), bell(0.03, C5, 0.1, 0.35)],
  close: [hiss(0, 1700, 0.1, 0.4, 700), bell(0.02, G4, 0.1, 0.35)],
  chat: [bell(0, A5, 0.09, 0.45), bell(0.1, E5, 0.22, 0.45)],
  joined: [bell(0, D5, 0.13, 0.45), bell(0.12, G5, 0.3, 0.45)],
  left: [bell(0, G5, 0.13, 0.4), bell(0.12, D5, 0.3, 0.4)],
} as const satisfies Record<string, readonly Layer[]>;

export type EffectName = keyof typeof EFFECTS;
export const EFFECT_NAMES = Object.keys(EFFECTS) as EffectName[];

export interface Loop {
  /** Seconds. A steady tone has a whole number of cycles in it, steady noise a whole number of its
   * own rounds (2 s, `noiseOf`), so both go on at the loop point. */
  length: number;
  layers: readonly Layer[];
}

const OVERLAP = 0.3;
/** A sound that never stops: it fades out over the start of the next round. */
const steady = (length: number, layer: Omit<Layer, "dur">): Layer => ({
  ...layer,
  dur: length + OVERLAP,
  attack: OVERLAP,
  hold: length - OVERLAP,
  even: true,
});

/** Machines near you. Low and dull on purpose: they sound for hours. */
export const LOOPS = {
  mine: {
    length: 2,
    layers: [
      steady(2, { wave: "noise", filter: "lowpass", f0: 420, vol: 0.5 }),
      steady(2, { wave: "square", f0: 82, vol: 0.09, cut: 700 }),
      thud(0.1, 420, 0.16, 0.5),
      hiss(0.1, 1300, 0.09, 0.4, 700),
      thud(0.6, 340, 0.16, 0.35),
      thud(1.1, 420, 0.16, 0.5),
      hiss(1.1, 1200, 0.09, 0.35, 700),
      thud(1.6, 340, 0.16, 0.35),
    ],
  },
  belt: {
    length: 2,
    layers: [
      steady(2, { wave: "noise", f0: 520, q: 1.2, vol: 0.4 }),
      steady(2, { wave: "triangle", f0: 165, vol: 0.16 }),
      ...Array.from({ length: 8 }, (_, i) => hiss(i / 4, 900 + (i % 2) * 180, 0.05, 0.22)),
    ],
  },
  arm: {
    length: 1,
    layers: [
      {
        wave: "square",
        dur: 0.42,
        f0: 250,
        f1: 410,
        vol: 0.12,
        cut: 1100,
        attack: 0.05,
        hold: 0.25,
      },
      hiss(0.44, 1700, 0.04, 0.4),
      {
        wave: "square",
        at: 0.5,
        dur: 0.42,
        f0: 410,
        f1: 250,
        vol: 0.12,
        cut: 1100,
        attack: 0.05,
        hold: 0.25,
      },
      hiss(0.94, 1400, 0.04, 0.3),
    ],
  },
  smelter: {
    length: 4,
    layers: [
      steady(4, { wave: "noise", filter: "lowpass", f0: 600, vol: 0.5 }),
      steady(4, { wave: "noise", f0: 380, q: 2, vol: 0.4 }),
      ...[0.21, 0.35, 0.83, 1.12, 1.64, 1.7, 2.18, 2.71, 3.05, 3.4, 3.47].map((at, i) =>
        hiss(at, 1400 + ((i * 7) % 5) * 260, 0.025, 0.3 + (i % 3) * 0.12),
      ),
    ],
  },
  crafter: {
    length: 1.6,
    layers: [
      steady(1.6, { wave: "triangle", f0: 220, vol: 0.12 }),
      hiss(0, 1900, 0.035, 0.45),
      hiss(0.2, 1500, 0.035, 0.35),
      hiss(0.4, 1900, 0.035, 0.45),
      thud(0.8, 520, 0.12, 0.45),
      { wave: "triangle", at: 0.8, dur: 0.14, f0: G5, vol: 0.12 },
      { ...hiss(1.1, 2600, 0.3, 0.22, 1500), attack: 0.03 },
    ],
  },
} as const satisfies Record<string, Loop>;

export type LoopName = keyof typeof LOOPS;
export const LOOP_NAMES = Object.keys(LOOPS) as LoopName[];

/**
 * The level that makes the sounds sit well together, set by measuring what is left above 300 Hz:
 * rare and important is loud, often heard is soft, machines lie under the music.
 */
export const LEVELS: Readonly<Record<EffectName | LoopName, number>> = {
  dayPassed: 0.62,
  dayFailed: 0.85,
  gameOver: 0.73,
  newDay: 0.86,
  prices: 1.2,
  step: 0.72,
  bump: 0.6,
  mineHit: 0.93,
  chopHit: 0.93,
  treeFall: 0.89,
  oreOut: 1.39,
  plant: 0.96,
  treeGrown: 0.74,
  jam: 0.74,
  craftDone: 1,
  pickUp: 0.71,
  moveItem: 1.29,
  select: 0.84,
  place: 0.93,
  turn: 1.54,
  remove: 2.19,
  refused: 1.53,
  sell: 0.92,
  open: 1.22,
  close: 1.28,
  chat: 1.33,
  joined: 1.03,
  left: 1.05,
  mine: 0.39,
  belt: 0.42,
  arm: 0.34,
  smelter: 0.51,
  crafter: 0.47,
};
