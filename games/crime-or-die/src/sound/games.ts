/** What the games in a casino and in an arcade sound like, each with sounds of its own. When they play: see `tables.ts`. */
import { Dice, Tape } from "./dsp";
import { type Bank, once } from "./sound";
import { hertzOf } from "./things";

/** Something small and hard that hits wood or felt, so many times, closer and closer together. */
function rattle(seconds: number, hits: number, hertz: number, seed: number): Tape {
  const dice = new Dice(seed);
  const tape = new Tape(seconds + 0.06, seed);
  for (let n = 0; n < hits; n++) {
    const at = (n / hits) * seconds + dice.of(0, 0.012);
    const [loud, own] = [dice.of(0.4, 1), hertz * dice.of(0.8, 1.25)];
    tape
      .ring({ at, lasts: 0.035, loud, notes: [own, own * 1.61, own * 2.3], falls: 6 })
      .hiss({ at, lasts: 0.008, loud: loud * 0.6, pass: "band", from: own * 1.8, q: 1.2 });
  }
  return tape;
}
/** One bell of a fanfare. */
function bell(tape: Tape, at: number, note: number, lasts: number, loud: number) {
  const from = hertzOf(note);
  for (const [long, much, higher, falls] of [
    [1, 1, 1, 5],
    [0.6, 0.45, 2.005, 6],
    [0.2, 0.4, 4.2, 7],
  ] as const) {
    const own = { lasts: lasts * long, loud: loud * much, from: from * higher };
    tape.tone({ at, ...own, attack: 0.002, falls });
  }
}
/** Coins that fall into a tray, one over the other. */
function coins(seconds: number, many: number, seed: number): Tape {
  const dice = new Dice(seed);
  const tape = new Tape(seconds + 0.35, seed);
  for (let n = 0; n < many; n++) {
    const at = seconds * (n / many) ** 0.85 + dice.of(0, 0.02);
    const hertz = dice.of(2100, 3300);
    const notes = [hertz, hertz * 1.52, hertz * 2.27];
    tape.ring({ at, lasts: dice.of(0.1, 0.26), loud: dice.of(0.35, 0.9), notes, falls: 6 });
  }
  return tape;
}

export const GAMES = {
  /** The ball of a roulette wheel goes round on the wood: a short bit, that is played again and again, and slower. */
  ball: once(0.2, () =>
    new Tape(0.34, 701)
      .hiss({ lasts: 0.33, loud: 0.7, pass: "band", from: 620, q: 2.2, attack: 0.09, falls: 1.5 })
      .tone({
        ...{ lasts: 0.33, loud: 0.8, from: 212, attack: 0.09, falls: 1.5 },
        ...{ shape: "triangle", wobble: [23, 0.08] },
      })
      .finish(),
  ),
  /** And it hits the metal between two numbers. */
  pocket: once(0.32, () =>
    new Tape(0.2, 709)
      .ring({ lasts: 0.09, loud: 1, notes: [1720, 2710, 4130], spread: 0.02, falls: 6 })
      .tone({ lasts: 0.05, loud: 0.8, from: 420, to: 260, falls: 4 })
      .ring({ at: 0.07, lasts: 0.06, loud: 0.4, notes: [1910, 2950], spread: 0.02, falls: 6 })
      .finish(),
  ),
  /** A strip of leather on the pegs of the money wheel. */
  flap: once(0.3, () =>
    new Tape(0.08, 719)
      .hiss({ lasts: 0.014, loud: 0.8, pass: "band", from: 1350, q: 1 })
      .tone({ lasts: 0.055, loud: 1, from: 330, to: 170, bends: 2, falls: 4 })
      .finish(),
  ),
  /** Dice in a cup. */
  shake: once(0.26, () => rattle(0.24, 7, 980, 727).finish()),
  /** One die lands on the cloth, and rolls over once more. */
  lands: once(0.4, () =>
    new Tape(0.26, 733)
      .tone({ lasts: 0.07, loud: 1, from: 240, to: 120, bends: 2, falls: 4 })
      .ring({ lasts: 0.04, loud: 0.8, notes: [1080, 1740, 2510], falls: 6 })
      .ring({ at: 0.09, lasts: 0.035, loud: 0.5, notes: [1240, 1980], falls: 6 })
      .ring({ at: 0.15, lasts: 0.03, loud: 0.25, notes: [1160, 1850], falls: 6 })
      .finish(),
  ),
  /** A reel of a slot machine falls into place. */
  stops: once(0.34, () =>
    new Tape(0.2, 739)
      .tone({ lasts: 0.09, loud: 1, from: 190, to: 85, bends: 2, falls: 4 })
      .ring({ lasts: 0.1, loud: 0.7, notes: [640, 1130, 1870], spread: 0.02, falls: 6 })
      .hiss({ lasts: 0.012, loud: 0.6, pass: "band", from: 2300 })
      .finish(),
  ),
  /** The race of the tin crooks begins. */
  starts: once(0.26, () =>
    new Tape(0.62, 743)
      .tone({ lasts: 0.55, loud: 1, from: 2380, hold: 0.42, attack: 0.02, wobble: [31, 0.035] })
      .tone({ lasts: 0.55, loud: 0.6, from: 2790, hold: 0.42, attack: 0.02, wobble: [31, 0.035] })
      .finish(),
  ),
  /** One small foot of tin. */
  tin: once(0.16, () =>
    new Tape(0.09, 751)
      .ring({ lasts: 0.06, loud: 1, notes: [1490, 2360, 3720], spread: 0.03, falls: 7 })
      .hiss({ lasts: 0.008, loud: 0.5, pass: "band", from: 2600 })
      .finish(),
  ),
  /** One of them falls on their nose. */
  tumbles: once(0.3, () =>
    new Tape(0.5, 757)
      .tone({ lasts: 0.14, loud: 0.7, from: 880, to: 340, bends: 1.5, falls: 2 })
      .ring({ at: 0.13, lasts: 0.14, loud: 1, notes: [740, 1260, 2080], spread: 0.03 })
      .ring({ at: 0.25, lasts: 0.1, loud: 0.6, notes: [910, 1510, 2390], spread: 0.03 })
      .ring({ at: 0.33, lasts: 0.08, loud: 0.35, notes: [830, 1420], spread: 0.03 })
      .finish(),
  ),
  /** The dealer takes the chips away. */
  rake: once(0.18, () =>
    rattle(0.3, 11, 2700, 761)
      .hiss({ lasts: 0.3, loud: 0.3, pass: "band", from: 1500, to: 900, attack: 0.05 })
      .finish(),
  ),
  /** The motor of a claw machine: a short bit, that is played again and again. */
  hoist: once(0.13, () =>
    new Tape(0.3, 769)
      .tone({
        ...{ lasts: 0.29, loud: 0.7, shape: "saw", from: 118, cut: 900 },
        ...{ attack: 0.07, falls: 1.5, wobble: [17, 0.03] },
      })
      .tone({ lasts: 0.29, loud: 0.4, from: 472, attack: 0.07, falls: 1.5 })
      .finish(),
  ),

  // --- Bonk a Cop and Uncanny ---
  /** A head comes up out of its hole. */
  peeks: once(0.13, () =>
    new Tape(0.09, 773)
      .tone({ lasts: 0.08, loud: 1, from: 260, to: 620, bends: 0.7, falls: 2, attack: 0.008 })
      .finish(),
  ),
  /** A soft hammer on a hard hat. */
  bonk: once(0.5, () =>
    new Tape(0.42, 787)
      .hiss({ lasts: 0.02, loud: 0.6, pass: "band", from: 1100 })
      .tone({ lasts: 0.17, loud: 1, from: 430, to: 165, bends: 3, falls: 3 })
      .ring({ lasts: 0.14, loud: 0.7, notes: [392, 655, 1010], spread: 0.02 })
      // And it springs back.
      .tone({ at: 0.09, lasts: 0.3, loud: 0.3, from: 300, to: 520, falls: 3, wobble: [19, 0.16] })
      .finish(),
  ),
  /** That was the nurse. */
  ouch: once(0.4, () =>
    new Tape(0.5, 797)
      .voice({
        ...{ lasts: 0.42, loud: 1, attack: 0.02, hold: 0.16, falls: 2, head: 1.15 },
        ...{ pitch: [420, 560, 390, 300], says: ["a", "a", "u"] },
      })
      .finish(),
  ),
  /** The light gun. */
  zap: once(0.2, () =>
    new Tape(0.16, 809)
      .tone({ lasts: 0.14, loud: 1, shape: "square", from: 1900, to: 260, bends: 2.4, cut: 4200 })
      .finish(),
  ),
  /** A tin can flies off the shelf. */
  can: once(0.4, () =>
    new Tape(0.6, 811)
      .ring({ lasts: 0.2, loud: 1, notes: [910, 1430, 2270, 3380], spread: 0.02 })
      .hiss({ lasts: 0.015, loud: 0.7, pass: "band", from: 2100 })
      .ring({ at: 0.21, lasts: 0.13, loud: 0.5, notes: [980, 1540, 2410], spread: 0.02 })
      .ring({ at: 0.34, lasts: 0.1, loud: 0.3, notes: [940, 1490], spread: 0.02 })
      .ring({ at: 0.42, lasts: 0.08, loud: 0.18, notes: [960, 1500], spread: 0.02 })
      .finish(),
  ),
  /** That was the cat. */
  meow: once(0.4, () =>
    new Tape(0.62, 821)
      .voice({
        ...{ lasts: 0.56, loud: 1, attack: 0.05, hold: 0.24, falls: 2, head: 1.5, breath: 0.06 },
        ...{ pitch: [520, 830, 790, 560], says: ["i", "e", "a", "u"] },
      })
      .finish(),
  ),

  // --- No Brakes ---
  /** Its engine, as an old cabinet makes it: a short bit, that is played again and again, and higher. */
  putter: once(0.1, () =>
    new Tape(0.2, 823)
      .tone({
        ...{ lasts: 0.19, loud: 1, shape: "square", from: 82, cut: 700 },
        ...{ attack: 0.04, falls: 1.2, wobble: [36, 0.12] },
      })
      .finish(),
  ),
  /** To another lane. */
  swerve: once(0.17, () =>
    new Tape(0.15, 827)
      .tone({
        ...{ lasts: 0.12, loud: 0.8, shape: "triangle", from: 640, to: 980 },
        ...{ attack: 0.01, falls: 2 },
      })
      .hiss({ lasts: 0.13, loud: 0.35, pass: "band", from: 1900, to: 2700, attack: 0.02 })
      .finish(),
  ),
  /** The end of it. */
  crunch: once(0.55, () =>
    new Tape(0.85, 829)
      .hiss({ lasts: 0.7, loud: 1, pass: "low", from: 3000, to: 180, falls: 3 })
      .tone({ lasts: 0.45, loud: 0.8, shape: "square", from: 210, to: 42, bends: 2, cut: 1400 })
      .drive(2.2)
      .ring({ at: 0.12, lasts: 0.3, loud: 0.3, notes: [620, 990, 1530], spread: 0.05 })
      .finish(),
  ),

  // --- What they won ---
  /** A few coins in the tray. */
  pays: once(0.3, () => coins(0.45, 9, 839).finish()),
  /** Everybody in the room looks up. */
  jackpot: once(0.5, () => {
    const tape = coins(2.3, 46, 853);
    const notes = [72, 76, 79, 84, 79, 84, 88, 91, 88, 91, 96, 100];
    for (const [n, note] of notes.entries()) bell(tape, n * 0.11, note, 0.55, 0.85);
    for (const note of [72, 79, 84, 88]) bell(tape, 1.4, note, 1.1, 0.6);
    return tape.room(0.6, 0.2).finish();
  }),
} as const satisfies Bank;
