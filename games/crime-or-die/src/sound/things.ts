/** What breaks, what opens, what somebody picks up, and what the screen itself says. */
import { Dice, Tape } from "./dsp";
import { type Bank, once } from "./sound";

/** Hertz of a note: 69 is the A of 440. */
export const hertzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12);

function crash(seconds: number, low: number, bits: number, seed: number): Tape {
  const dice = new Dice(seed);
  const tape = new Tape(seconds, seed)
    .hiss({ lasts: 0.07, loud: 2, pass: "low", from: 3400, to: 700, falls: 3 })
    .tone({ lasts: 0.2, loud: 1, from: low * 2, to: low * 0.6, bends: 2.5, falls: 4 })
    .ring({ lasts: seconds * 0.4, loud: 0.5, notes: [311, 523, 842, 1290, 2070], spread: 0.08 });
  // Sheet metal folds: many short tears, so close together that it is one crunch.
  for (let n = 0; n < bits * 2; n++) {
    const at = 0.01 + seconds * 0.3 * dice.next();
    const loud = 1.5 * (1 - at / (seconds * 0.36)) * dice.of(0.3, 1);
    const own = { at, loud, lasts: dice.of(0.012, 0.045), falls: 3 };
    tape.hiss({ ...own, pass: "band", from: dice.of(450, 2600), q: dice.of(1, 3) });
  }
  tape.drive(1.8);
  // And pieces come down on the street.
  for (let n = 0; n < bits; n++) {
    const at = 0.03 + (seconds - 0.2) * dice.next() ** 1.8;
    const loud = 0.34 * (1 - at / seconds) * dice.of(0.4, 1);
    const hertz = dice.of(700, 3600);
    tape
      .hiss({ at, lasts: dice.of(0.02, 0.07), loud, pass: "band", from: hertz, q: 2 })
      .ring({ at, lasts: dice.of(0.05, 0.2), loud, notes: [hertz, hertz * 1.47, hertz * 2.13] });
  }
  return tape;
}
function glass(seconds: number, many: number, seed: number): Tape {
  const dice = new Dice(seed);
  const tape = new Tape(seconds, seed).hiss({
    ...{ lasts: 0.07, loud: 0.9, pass: "high", from: 2600, attack: 0.001, falls: 4 },
  });
  for (let n = 0; n < many; n++) {
    const at = seconds * 0.75 * dice.next() ** 2;
    const loud = 0.5 * (1 - at / seconds) * dice.of(0.3, 1);
    const lasts = dice.of(0.03, 0.16);
    tape.tone({ at, lasts, loud, from: dice.of(2300, 8600), attack: 0.0008, falls: 6 });
  }
  return tape;
}
/** A few short notes, one after the other, on something between a bell and a toy. */
function chime(notes: readonly number[], every: number, lasts: number, hard = 0.3): Tape {
  const tape = new Tape(notes.length * every + lasts + 0.3, 7);
  notes.forEach((note, n) => {
    const from = hertzOf(note);
    const at = n * every;
    tape
      .tone({ at, lasts, loud: 0.8, from, attack: 0.003, falls: 5 })
      .tone({ at, lasts: lasts * 0.5, loud: hard, from: from * 2.01, attack: 0.002, falls: 6 })
      .tone({ at, lasts: lasts * 0.2, loud: hard, from: from * 5.4, attack: 0.001, falls: 6 });
  });
  return tape.room(0.4, 0.2);
}
/** One foot on the ground: the heel, and then the rest. */
const step = (seed: number, hertz: number) => () =>
  new Tape(0.12, seed)
    .hiss({ lasts: 0.035, loud: 1, pass: "band", from: hertz, to: hertz * 0.6, q: 1.1 })
    .hiss({ at: 0.03, lasts: 0.06, loud: 0.45, pass: "band", from: hertz * 1.7, q: 0.9 })
    .tone({ lasts: 0.05, loud: 0.5, from: 130, to: 70, falls: 3 })
    .finish();

export const THINGS = {
  glass: once(0.45, () => glass(0.9, 34, 107).finish()),
  /** One bottle, or a lamp. */
  tinkle: once(0.3, () => glass(0.4, 12, 109).finish()),
  /** A dent. */
  bump: once(0.4, () =>
    new Tape(0.36, 113)
      .hiss({ lasts: 0.04, loud: 0.8, pass: "low", from: 1700, to: 500, falls: 3 })
      .tone({ lasts: 0.15, loud: 1, from: 140, to: 58, bends: 2, falls: 3.5 })
      .ring({ lasts: 0.24, loud: 0.5, notes: [233, 397, 611], spread: 0.03 })
      .drive(1.8)
      .finish(),
  ),
  crash: once(0.68, () => crash(0.85, 70, 12, 127).finish()),
  /** Nobody drives on after this one. */
  wreck: once(0.88, () => {
    const pieces = glass(0.9, 26, 137);
    return crash(1.4, 52, 26, 131).lay(pieces, 0.5, 0.05).finish();
  }),
  /** Iron on stone, for as long as it slides. */
  scrape: once(0.26, () =>
    new Tape(0.34, 139)
      .hiss({ lasts: 0.32, loud: 0.8, pass: "band", from: 2900, to: 2300, q: 3, attack: 0.02 })
      .hiss({ lasts: 0.3, loud: 0.5, pass: "band", from: 1240, q: 5, attack: 0.02 })
      .finish(),
  ),
  wood: once(0.4, () =>
    new Tape(0.42, 149)
      .hiss({ lasts: 0.02, loud: 1, pass: "band", from: 1700, q: 1 })
      .ring({ lasts: 0.12, loud: 1, notes: [271, 463, 787], spread: 0.04 })
      .hiss({ at: 0.05, lasts: 0.025, loud: 0.7, pass: "band", from: 1100, q: 1.6 })
      .hiss({ at: 0.11, lasts: 0.03, loud: 0.5, pass: "band", from: 1500, q: 1.6 })
      .ring({ at: 0.13, lasts: 0.1, loud: 0.4, notes: [342, 571], spread: 0.04 })
      .hiss({ at: 0.22, lasts: 0.03, loud: 0.25, pass: "band", from: 900, q: 1.6 })
      .finish(),
  ),
  /** Something of iron or plastic flies off. */
  clatter: once(0.36, () =>
    new Tape(0.6, 151)
      .ring({ lasts: 0.16, loud: 1, notes: [431, 733, 1210, 1890], spread: 0.03 })
      .ring({ at: 0.14, lasts: 0.12, loud: 0.6, notes: [520, 860, 1430], spread: 0.03 })
      .ring({ at: 0.27, lasts: 0.09, loud: 0.35, notes: [480, 810, 1350], spread: 0.03 })
      .ring({ at: 0.37, lasts: 0.07, loud: 0.2, notes: [540, 900], spread: 0.03 })
      .hiss({ lasts: 0.03, loud: 0.6, pass: "band", from: 2400 })
      .finish(),
  ),
  /** A hedge, or a tree that somebody drives into. */
  leaves: once(0.24, () =>
    new Tape(0.45, 157)
      .hiss({ lasts: 0.4, loud: 1, pass: "high", from: 2600, attack: 0.03, falls: 4 })
      .hiss({ at: 0.07, lasts: 0.2, loud: 0.6, pass: "band", from: 1500, attack: 0.03 })
      .finish(),
  ),
  /** A wall. */
  stone: once(0.62, () =>
    new Tape(1.1, 163)
      .hiss({ lasts: 0.2, loud: 1, pass: "low", from: 1500, to: 200, falls: 3 })
      .tone({ lasts: 0.3, loud: 1, from: 95, to: 38, bends: 2, falls: 3 })
      .drive(2)
      .hiss({ at: 0.1, lasts: 0.09, loud: 0.5, pass: "band", from: 700, q: 1.4 })
      .hiss({ at: 0.24, lasts: 0.08, loud: 0.4, pass: "band", from: 520, q: 1.4 })
      .hiss({ at: 0.37, lasts: 0.12, loud: 0.34, pass: "band", from: 610, q: 1.4 })
      .hiss({ at: 0.1, lasts: 0.9, loud: 0.16, pass: "band", from: 2600, to: 1500, falls: 3 })
      .finish(),
  ),
  /** Somebody comes down on the street. */
  body: once(0.36, () =>
    new Tape(0.3, 167)
      .hiss({ lasts: 0.09, loud: 1, pass: "low", from: 600, to: 160, falls: 3 })
      .tone({ lasts: 0.12, loud: 0.9, from: 105, to: 48, falls: 3 })
      .hiss({ at: 0.1, lasts: 0.07, loud: 0.4, pass: "low", from: 700, to: 250, falls: 3 })
      .finish(),
  ),
  /** Into the water. */
  splash: once(0.46, () =>
    new Tape(1, 173)
      .hiss({ lasts: 0.5, loud: 1, pass: "band", from: 700, to: 2300, attack: 0.02, falls: 4 })
      .hiss({ at: 0.05, lasts: 0.9, loud: 0.5, pass: "high", from: 2300, attack: 0.09, falls: 4 })
      .tone({ lasts: 0.2, loud: 0.5, from: 190, to: 65, falls: 4 })
      .finish(),
  ),
  stroke: once(0.16, () =>
    new Tape(0.6, 179)
      .hiss({ lasts: 0.55, loud: 1, pass: "band", from: 520, to: 1250, q: 1, attack: 0.16 })
      .finish(),
  ),
  stepA: once(0.075, step(181, 1250)),
  stepB: once(0.075, step(191, 1080)),
  /** Over a fence. */
  climb: once(0.24, () =>
    new Tape(0.5, 193)
      .ring({ lasts: 0.1, loud: 0.7, notes: [820, 1490, 2330, 3150], spread: 0.05 })
      .ring({ at: 0.13, lasts: 0.09, loud: 0.5, notes: [910, 1560, 2480], spread: 0.05 })
      .hiss({ at: 0.24, lasts: 0.2, loud: 0.3, pass: "band", from: 700, to: 1200, attack: 0.08 })
      .ring({ at: 0.3, lasts: 0.09, loud: 0.4, notes: [780, 1410, 2260], spread: 0.05 })
      .finish(),
  ),

  /** The door of a car: it falls shut. */
  door: once(0.34, () =>
    new Tape(0.3, 197)
      .hiss({ lasts: 0.016, loud: 0.7, pass: "band", from: 2100, q: 1.6 })
      .tone({ at: 0.012, lasts: 0.13, loud: 1, from: 128, to: 66, bends: 2, falls: 4 })
      .hiss({ at: 0.012, lasts: 0.06, loud: 0.8, pass: "low", from: 900, to: 260 })
      .hiss({ at: 0.05, lasts: 0.012, loud: 0.3, pass: "band", from: 3100, q: 2 })
      .finish(),
  ),
  /** The bell over the door of a shop. */
  bell: once(0.2, () =>
    new Tape(1, 199)
      .ring({ lasts: 0.8, loud: 1, notes: [2093, 3322, 5588], falls: 6 })
      .ring({ at: 0.13, lasts: 0.8, loud: 0.8, notes: [1661, 2637, 4435], falls: 6 })
      .finish(),
  ),
  /** The big doors of a lift, a station or a garage. */
  slide: once(0.2, () =>
    new Tape(0.6, 211)
      .hiss({ lasts: 0.45, loud: 0.6, pass: "band", from: 500, to: 900, q: 1.4, attack: 0.1 })
      .hiss({ at: 0.44, lasts: 0.05, loud: 0.9, pass: "low", from: 700, to: 200 })
      .finish(),
  ),
  /** Two notes before somebody says that the tram leaves. */
  gong: once(0.26, () => chime([76, 72], 0.32, 1, 0.12).finish()),

  /** A few coins. */
  coin: once(0.24, () =>
    new Tape(0.45, 223)
      .tone({ lasts: 0.08, loud: 0.7, shape: "square", from: 988, cut: 5200, falls: 2 })
      .tone({
        ...{ at: 0.07, lasts: 0.34, loud: 0.7, shape: "square", from: 1319 },
        ...{ cut: 5200, falls: 5 },
      })
      .finish(),
  ),
  /** The drawer of a till: much more than a few coins. */
  cash: once(0.42, () =>
    new Tape(1, 227)
      .hiss({ lasts: 0.03, loud: 0.8, pass: "band", from: 1500, q: 1.4 })
      .hiss({ at: 0.07, lasts: 0.04, loud: 0.6, pass: "band", from: 2300, q: 1.4 })
      .ring({ at: 0.09, lasts: 0.85, loud: 1, notes: [2349, 3136, 4699, 6272], falls: 6 })
      .hiss({ at: 0.2, lasts: 0.05, loud: 0.5, pass: "low", from: 900, to: 300 })
      .finish(),
  ),
  /** Something to put in their pocket. */
  pickup: once(0.26, () => chime([79, 84], 0.07, 0.24).finish()),
  /** Bought. */
  buy: once(0.32, () => chime([72, 76, 79, 84], 0.055, 0.3).finish()),
  /** That does not go. */
  no: once(0.2, () =>
    new Tape(0.32, 229)
      .tone({ lasts: 0.11, loud: 1, shape: "square", from: 156, cut: 900, falls: 1 })
      .tone({ at: 0.15, lasts: 0.15, loud: 1, shape: "square", from: 147, cut: 900, falls: 1 })
      .finish(),
  ),
  tap: once(0.12, () =>
    new Tape(0.06, 233)
      .tone({ lasts: 0.04, loud: 1, from: 1150, to: 720, falls: 5 })
      .hiss({ lasts: 0.008, loud: 0.5, pass: "band", from: 3000 })
      .finish(),
  ),
  /** The phone comes out, and goes away. */
  open: once(0.14, () =>
    new Tape(0.14, 239)
      .tone({ lasts: 0.11, loud: 1, from: 420, to: 880, bends: 2, falls: 3, attack: 0.006 })
      .finish(),
  ),
  shut: once(0.12, () =>
    new Tape(0.13, 241)
      .tone({ lasts: 0.1, loud: 1, from: 760, to: 380, bends: 2, falls: 3, attack: 0.006 })
      .finish(),
  ),
  /** Somebody dials: two notes for every key, as on a real phone. */
  dials: once(0.3, () => {
    const tape = new Tape(0.8, 659);
    for (const [k, notes] of [
      [852, 1477],
      [697, 1209],
      [697, 1209],
    ].entries()) {
      for (const from of notes) {
        tape.tone({ at: k * 0.26, lasts: 0.16, loud: 0.5, from, attack: 0.008, hold: 0.13 });
      }
    }
    return tape.finish();
  }),
  /** The radio, between two stations. */
  dial: once(0.2, () =>
    new Tape(0.42, 647)
      .hiss({ lasts: 0.4, loud: 0.8, pass: "band", from: 1300, to: 3400, q: 1, hold: 0.2 })
      .tone({ at: 0.05, lasts: 0.2, loud: 0.4, from: 2400, to: 700, falls: 1, attack: 0.02 })
      .tone({ at: 0.22, lasts: 0.14, loud: 0.3, from: 500, to: 1900, falls: 1, attack: 0.02 })
      .drive(1.5)
      .finish(),
  ),
  message: once(0.24, () => chime([88, 83, 88], 0.08, 0.2, 0.15).finish()),

  /** The police want them more than a moment ago. */
  heat: once(0.4, () =>
    new Tape(0.75, 251)
      .hiss({ lasts: 0.06, loud: 0.4, pass: "band", from: 2100, q: 1.6 })
      .tone({
        ...{ at: 0.05, lasts: 0.3, loud: 0.8, shape: "saw", from: 392, to: 784 },
        ...{ bends: 1.4, cut: 2100, falls: 1, attack: 0.01 },
      })
      .tone({
        ...{ at: 0.34, lasts: 0.32, loud: 0.8, shape: "saw", from: 523, to: 1047 },
        ...{ bends: 1.4, cut: 2100, falls: 1.5, attack: 0.01 },
      })
      .finish(),
  ),
  /** And not at all any more. */
  lost: once(0.32, () => chime([81, 76, 72, 69], 0.13, 0.7, 0.12).finish()),
  /** It is over for them. */
  down: once(0.6, () =>
    new Tape(2.2, 257)
      .tone({ lasts: 2, loud: 1, from: 98, to: 41, bends: 1.6, falls: 3 })
      .tone({
        ...{ lasts: 1.5, loud: 0.5, shape: "saw", from: 196, to: 82 },
        ...{ bends: 1.6, cut: 700, falls: 3 },
      })
      .hiss({ lasts: 0.4, loud: 0.5, pass: "low", from: 900, to: 100, falls: 4 })
      .finish(),
  ),
  /** Two beats of a heart, when there is not much left. */
  heart: once(0.42, () =>
    new Tape(0.5, 263)
      .tone({ lasts: 0.12, loud: 1, from: 78, to: 44, falls: 3, attack: 0.006 })
      .tone({ at: 0.2, lasts: 0.14, loud: 0.75, from: 70, to: 40, falls: 3, attack: 0.006 })
      .finish(),
  ),
  /** The quota is in. */
  quota: once(0.45, () => chime([72, 76, 79, 84, 79, 84, 88], 0.11, 0.6).finish()),
  /** The day is almost over. */
  bong: once(0.45, () =>
    new Tape(2.2, 269)
      .ring({ lasts: 2, loud: 1, notes: [392, 587, 784, 1175, 1568], falls: 4 })
      .finish(),
  ),
  /** More at once: the next step of a combo. */
  combo: once(0.26, () => chime([84, 91], 0.05, 0.22, 0.4).finish()),

  // In a casino.
  card: once(0.2, () =>
    new Tape(0.1, 271)
      .hiss({ lasts: 0.07, loud: 1, pass: "band", from: 2400, to: 4300, q: 1, attack: 0.012 })
      .finish(),
  ),
  chip: once(0.2, () =>
    new Tape(0.2, 277)
      .ring({ lasts: 0.05, loud: 1, notes: [2890, 4170, 5630], falls: 7 })
      .ring({ at: 0.055, lasts: 0.05, loud: 0.7, notes: [3010, 4330, 5790], falls: 7 })
      .finish(),
  ),
  /** One symbol further on the reels. */
  reel: once(0.12, () =>
    new Tape(0.05, 281)
      .hiss({ lasts: 0.012, loud: 1, pass: "band", from: 1900, q: 2 })
      .tone({ lasts: 0.03, loud: 0.6, from: 640, to: 420 })
      .finish(),
  ),
  win: once(0.42, () => chime([76, 79, 84, 88, 84, 88, 91, 96, 91, 96], 0.075, 0.4, 0.5).finish()),
} as const satisfies Bank;
