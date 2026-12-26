/** The band that plays on the radio: one note of every instrument. Played faster it is a higher one. */
import { Tape, type Tone } from "./dsp";
import { type Bank, once, type Sound } from "./sound";
import { hertzOf } from "./things";

/**
 * The note that every instrument was made with, by its number in every music program: 60 is the C in the middle of a piano.
 * In the middle of what it plays, so nothing has to go much faster or slower.
 */
export const BASE = {
  ...{ bass: 38, growl: 36, piano: 64, organ: 63, pluck: 74, banjo: 65, brass: 67 },
  ...{ lead: 75, pad: 63, fiddle: 77, flute: 74, slam: 31, super: 77 },
} as const;
const own = (who: keyof typeof BASE): number => hertzOf(BASE[who]);
const [BASS, GROWL, PIANO, ORGAN] = [own("bass"), own("growl"), own("piano"), own("organ")];
const [PLUCK, BANJO, BRASS] = [own("pluck"), own("banjo"), own("brass")];
const [LEAD, PAD, FIDDLE, FLUTE] = [own("lead"), own("pad"), own("fiddle"), own("flute")];
const [SLAM, SUPER] = [own("slam"), own("super")];

/** All that hang on one string: `loud` of the first, and of every next one. The high ones end first. */
const strings = (lasts: number, from: number, loud: readonly number[], shorter: number): Tone[] =>
  loud.map((l, k) => ({
    ...{ lasts: lasts / (1 + k * shorter), loud: l, from: from * (k + 1), attack: 0.0015 },
    falls: 4,
  }));
const play = (seconds: number, all: readonly Tone[], seed = 601): Tape => {
  const tape = new Tape(seconds, seed);
  for (const t of all) tape.tone(t);
  return tape;
};
/** The same note a little too high and a little too low at once: that makes it wide. */
const wide = (t: Omit<Tone, "from">, from: number, off: number): Tone[] =>
  [-off, 0, off].map((o) => ({ ...t, from: from * (1 + o) }));

const note = (make: Sound["make"]) => once(1, make);

export const BAND = {
  kick: note(() =>
    new Tape(0.32, 607)
      .tone({ lasts: 0.3, loud: 1, from: 165, to: 44, bends: 5, falls: 4 })
      .hiss({ lasts: 0.012, loud: 0.5, pass: "band", from: 2400 })
      .drive(1.5)
      .finish(),
  ),
  snare: note(() =>
    new Tape(0.26, 613)
      .hiss({ lasts: 0.2, loud: 1, pass: "band", from: 2100, to: 1500, q: 0.6, falls: 5 })
      .hiss({ lasts: 0.12, loud: 0.5, pass: "high", from: 4500, falls: 5 })
      .tone({ lasts: 0.11, loud: 0.8, from: 232, to: 165, falls: 4 })
      .drive(1.4)
      .finish(),
  ),
  clap: note(() =>
    new Tape(0.4, 617)
      .hiss({ lasts: 0.012, loud: 0.8, pass: "band", from: 1500, q: 1.2 })
      .hiss({ at: 0.013, lasts: 0.012, loud: 0.8, pass: "band", from: 1600, q: 1.2 })
      .hiss({ at: 0.027, lasts: 0.2, loud: 1, pass: "band", from: 1450, q: 1.1, falls: 6 })
      .room(0.35, 0.25)
      .finish(),
  ),
  hat: note(() =>
    new Tape(0.07, 619)
      .hiss({ lasts: 0.055, loud: 1, pass: "high", from: 8200, falls: 5 })
      .finish(),
  ),
  ride: note(() =>
    new Tape(0.42, 631)
      .hiss({ lasts: 0.36, loud: 1, pass: "high", from: 7400, falls: 5 })
      .ring({ lasts: 0.3, loud: 0.2, notes: [5230, 7710, 9120], falls: 5 })
      .finish(),
  ),
  shaker: note(() =>
    new Tape(0.1, 641)
      .hiss({ lasts: 0.085, loud: 1, pass: "band", from: 6400, q: 0.9, attack: 0.028, falls: 4 })
      .finish(),
  ),
  rim: note(() =>
    new Tape(0.09, 643)
      .ring({ lasts: 0.05, loud: 1, notes: [1720, 2480], falls: 6 })
      .hiss({ lasts: 0.006, loud: 0.6, pass: "band", from: 3200 })
      .finish(),
  ),

  bass: note(() =>
    play(1.8, [
      { lasts: 1.7, loud: 0.9, from: BASS, falls: 2.5, attack: 0.004 },
      { lasts: 1.4, loud: 0.6, shape: "saw", from: BASS, cut: 420, falls: 3, attack: 0.004 },
      { lasts: 0.16, loud: 0.5, shape: "saw", from: BASS, cut: 1900, falls: 4 },
    ])
      .drive(1.4)
      .finish(),
  ),
  /** Two saws that do not agree. */
  growl: note(() =>
    play(2, [
      ...wide(
        { lasts: 1.9, loud: 0.5, shape: "saw", cut: 640, falls: 1, attack: 0.006 },
        GROWL,
        0.007,
      ),
      { lasts: 1.9, loud: 0.8, from: GROWL, falls: 1, attack: 0.006 },
    ])
      .drive(1.8)
      .finish(),
  ),
  piano: note(() =>
    play(2.4, [
      { lasts: 2.3, loud: 0.9, from: PIANO, falls: 4, attack: 0.003 },
      { lasts: 1.2, loud: 0.22, from: PIANO * 2.002, falls: 4, attack: 0.003 },
      { lasts: 0.5, loud: 0.12, from: PIANO * 3.01, falls: 5 },
      { lasts: 0.14, loud: 0.16, from: PIANO * 14.1, falls: 6 },
    ])
      .drive(1.3)
      .finish(),
  ),
  organ: note(() =>
    play(
      3,
      [0.8, 0.6, 0.45, 0.2, 0.16].map((loud, n) => ({
        ...{ lasts: 2.9, loud, from: ORGAN * ([1, 2, 3, 4, 6][n] ?? 1) },
        ...{ attack: 0.008, hold: 2.4, falls: 1, wobble: [6.2, 0.003] as const },
      })),
    ).finish(),
  ),
  pluck: note(() =>
    play(0.8, [
      { lasts: 0.7, loud: 0.7, shape: "triangle", from: PLUCK, falls: 5 },
      { lasts: 0.22, loud: 0.5, shape: "saw", from: PLUCK * 1.003, cut: 4200, falls: 5 },
    ]).finish(),
  ),
  banjo: note(() =>
    play(0.9, strings(0.8, BANJO, [0.7, 0.6, 0.5, 0.42, 0.3, 0.26, 0.2, 0.15], 0.55))
      .hiss({ lasts: 0.008, loud: 0.5, pass: "band", from: 3400 })
      .finish(),
  ),
  brass: note(() =>
    play(
      1.2,
      wide(
        { lasts: 1.1, loud: 0.5, shape: "saw", cut: 2600, attack: 0.03, hold: 0.55, falls: 3 },
        BRASS,
        0.004,
      ),
    )
      .drive(1.5)
      .finish(),
  ),
  lead: note(() =>
    play(
      1.8,
      (["square", "saw"] as const).map((shape, n) => ({
        ...{ lasts: 1.7, loud: 0.6 - n * 0.2, shape, from: LEAD * (1 + n * 0.005), cut: 4000 },
        ...{ attack: 0.01, hold: 1.1, falls: 2, wobble: [5.4, 0.006] as const },
      })),
    ).finish(),
  ),
  pad: note(() =>
    play(
      4.8,
      wide(
        { lasts: 4.7, loud: 0.5, shape: "saw", cut: 950, attack: 0.3, hold: 3.2, falls: 2 },
        PAD,
        0.006,
      ),
    ).finish(),
  ),
  fiddle: note(() =>
    play(1.6, [
      {
        ...{ lasts: 1.5, loud: 0.8, shape: "saw", from: FIDDLE, cut: 3800 },
        ...{ attack: 0.045, hold: 0.9, falls: 2, wobble: [5.8, 0.009] },
      },
    ])
      .hiss({ lasts: 1.2, loud: 0.05, pass: "band", from: 3300, attack: 0.05 })
      .finish(),
  ),
  /**
   * A kick that is a bass as well: it drops onto a note, and that is so much too loud for the tape that it growls until the next
   * one comes.
   */
  slam: note(() =>
    new Tape(0.5, 647)
      .tone({ lasts: 0.44, loud: 1, from: SLAM * 7, to: SLAM, bends: 14, hold: 0.2, falls: 2 })
      .tone({ lasts: 0.4, loud: 0.35, from: SLAM * 2, attack: 0.03, hold: 0.2, falls: 2 })
      .tone({ lasts: 0.02, loud: 0.7, shape: "square", from: 1900, to: 700, falls: 5 })
      .drive(6)
      .through("low", 2600)
      .drive(1.6)
      .finish(),
  ),
  /** Seven saws that nearly agree, with the same an octave lower: the sound of ten thousand hands in the air. */
  super: note(() =>
    play(1.9, [
      ...[-0.011, -0.007, -0.003, 0, 0.004, 0.0075, 0.0115].map((off): Tone => {
        return {
          ...{ lasts: 1.8, loud: 0.3, shape: "saw", from: SUPER * (1 + off), cut: 6200 },
          ...{ attack: 0.006, hold: 1.2, falls: 2 },
        };
      }),
      ...wide(
        { lasts: 1.8, loud: 0.22, shape: "saw", cut: 3000, attack: 0.008, hold: 1.2, falls: 2 },
        SUPER / 2,
        0.006,
      ),
    ])
      .drive(1.3)
      .room(0.5, 0.3)
      .finish(),
  ),
  /** Everybody in the hall, on the beat. */
  hall: note(() => {
    const tape = new Tape(0.6, 653);
    for (let who = 0; who < 9; who++) {
      const from = [128, 142, 155, 171, 190, 214, 246, 262, 290][who] ?? 150;
      tape.voice({
        ...{ at: who * 0.004, lasts: 0.2 + (who % 3) * 0.02, loud: 0.5 },
        ...{ pitch: [from * 1.1, from * 1.35, from], says: ["e", "e", "i"] },
        ...{ head: from > 200 ? 1.15 : 1, attack: 0.015, hold: 0.07, falls: 3 },
      });
    }
    return tape.drive(1.6).room(0.6, 0.5).finish();
  }),
  flute: note(() =>
    play(1.8, [
      {
        ...{ lasts: 1.7, loud: 0.8, from: FLUTE, attack: 0.05, hold: 1.1, falls: 2 },
        wobble: [4.9, 0.007],
      },
      { lasts: 1.7, loud: 0.13, from: FLUTE * 2, attack: 0.07, hold: 1, falls: 2 },
    ])
      .hiss({ lasts: 0.1, loud: 0.12, pass: "band", from: 2300, attack: 0.02 })
      .finish(),
  ),
} as const satisfies Bank;
