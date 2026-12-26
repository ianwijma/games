/** Everything that shoots, hits or goes off. Every sound is made here from nothing: see `dsp.ts`. */
import { Dice, RATE, Tape } from "./dsp";
import { type Bank, once, round } from "./sound";

interface Shot {
  /** Seconds, and how much of it is the crack, the push and what comes back from the houses. */
  seconds: number;
  crack: number;
  push: number;
  tail: number;
  /** Hertz where the push begins and where the noise begins to fall. */
  low: number;
  bright: number;
  fat: number;
}
/** What all guns have: a crack, air that is pushed away, and an echo off the houses. */
function shot({ seconds, crack, push, tail, low, bright, fat }: Shot, seed: number): Tape {
  return new Tape(seconds, seed)
    .hiss({ lasts: 0.014, loud: crack * 2.2, pass: "high", from: 2400, attack: 0.0004, falls: 3 })
    .hiss({
      ...{ lasts: 0.05 + fat * 0.05, loud: crack * 2.4, pass: "low", from: bright },
      ...{ to: bright * 0.14, attack: 0.0006, falls: 3.4 },
    })
    .hiss({
      ...{ lasts: 0.07 + fat * 0.06, loud: crack * 1.5, pass: "band", from: 950, to: 420, q: 0.9 },
      ...{ attack: 0.001, falls: 4 },
    })
    .tone({
      ...{ lasts: 0.05 + fat * 0.06, loud: push * 0.7, from: low, to: low * 0.3, bends: 2.5 },
      ...{ attack: 0.001, falls: 4 },
    })
    .drive(1.9)
    .hiss({
      ...{ at: 0.012, lasts: seconds - 0.02, loud: tail, pass: "low", from: bright * 0.42 },
      ...{ to: 190, attack: 0.012, falls: 6 },
    })
    .echo(0.03, 0.35 + fat * 0.4, 0.16 + fat * 0.05);
}

/** Pieces that come down after a blast, or crackle in a fire. */
function crackle(
  tape: Tape,
  seed: number,
  from: number,
  to: number,
  many: number,
  loud: number,
  /** How narrow every tick is. A narrow one knocks, a wide one hisses. */
  q = 3,
) {
  const dice = new Dice(seed);
  for (let n = 0; n < many; n++) {
    const at = from + (to - from) * dice.next() ** 1.6;
    const hertz = dice.of(900, 4200);
    const each = loud * dice.of(0.3, 1);
    tape.hiss({ at, lasts: dice.of(0.008, 0.04), loud: each, pass: "band", from: hertz, q });
  }
  return tape;
}

function blast(seconds: number, low: number, seed: number): Tape {
  const tape = new Tape(seconds, seed)
    .hiss({ lasts: 0.03, loud: 1.2, pass: "high", from: 1200, attack: 0.001, falls: 3 })
    .hiss({
      ...{ lasts: seconds * 0.55, loud: 1.5, pass: "low", from: 2400, to: 90 },
      ...{ attack: 0.003, hold: 0.04, falls: 5 },
    })
    .tone({
      ...{ lasts: seconds * 0.6, loud: 1.4, from: low * 2.4, to: low * 0.55, bends: 3 },
      ...{ attack: 0.004, hold: 0.05, falls: 4 },
    })
    .drive(3)
    .hiss({
      ...{ at: 0.08, lasts: seconds - 0.1, loud: 0.42, pass: "low", from: 700, to: 70 },
      ...{ attack: 0.12, falls: 3.4 },
    });
  return crackle(tape, seed + 5, 0.18, seconds * 0.8, 26, 0.16).echo(0.08, 1.6, 0.25);
}

/** Fire, as it burns on and on: it crackles, over a deep breath. `loud`: of that breath. */
function fire(seconds: number, loud: number, many: number, seed: number): Float32Array {
  const more = seconds * 1.3;
  const tape = new Tape(more, seed)
    .hiss({ lasts: more, loud, pass: "low", from: 230, attack: 0.001, falls: 0, hold: 99 })
    .hiss({ lasts: more, loud, pass: "band", from: 150, q: 3, attack: 0.001, hold: 99 });
  // It breathes.
  const { data } = tape;
  for (let i = 0; i < data.length; i++) {
    const t = i / RATE;
    data[i] = (data[i] ?? 0) * (0.7 + 0.2 * Math.sin(t * 13.1) + 0.14 * Math.sin(t * 29.7 + 1));
  }
  return crackle(tape, seed + 3, 0, more, many, 1.1, 9).loop(seconds);
}

export const GUNS = {
  pistol: once(0.5, () =>
    shot(
      { seconds: 0.5, crack: 1, push: 0.9, tail: 0.13, low: 230, bright: 5200, fat: 0.6 },
      3,
    ).finish(),
  ),
  revolver: once(0.6, () =>
    shot(
      { seconds: 0.85, crack: 1.1, push: 1.3, tail: 0.2, low: 175, bright: 4200, fat: 1.4 },
      5,
    ).finish(),
  ),
  smg: once(0.4, () =>
    shot(
      { seconds: 0.24, crack: 1, push: 0.6, tail: 0.1, low: 290, bright: 6200, fat: 0.2 },
      7,
    ).finish(),
  ),
  rifle: once(0.48, () =>
    shot(
      { seconds: 0.38, crack: 1.2, push: 0.9, tail: 0.16, low: 210, bright: 6800, fat: 0.5 },
      9,
    ).finish(),
  ),
  minigun: once(0.42, () =>
    shot(
      { seconds: 0.2, crack: 1, push: 1.1, tail: 0.1, low: 190, bright: 4800, fat: 0.3 },
      11,
    ).finish(),
  ),
  /** And the slide that puts the next shell in. */
  shotgun: once(0.65, () =>
    shot({ seconds: 0.95, crack: 1.3, push: 1.4, tail: 0.24, low: 150, bright: 3600, fat: 2 }, 13)
      .hiss({ at: 0.43, lasts: 0.05, loud: 0.2, pass: "band", from: 1900, q: 2 })
      .ring({ at: 0.43, lasts: 0.07, loud: 0.1, notes: [1370, 2210, 3140] })
      .hiss({ at: 0.56, lasts: 0.045, loud: 0.24, pass: "band", from: 1300, q: 2 })
      .ring({ at: 0.56, lasts: 0.08, loud: 0.13, notes: [980, 1730, 2650] })
      .finish(),
  ),
  sniper: once(0.75, () =>
    shot({ seconds: 1.7, crack: 1.5, push: 1.5, tail: 0.32, low: 165, bright: 7200, fat: 1.6 }, 17)
      .echo(0.24, 1.4, 0.24)
      .finish(),
  ),
  cannon: once(0.95, () => blast(1.7, 62, 19).finish()),
  /** A hollow tube that spits something out. */
  launcher: once(0.5, () =>
    new Tape(0.5, 23)
      .tone({ lasts: 0.22, loud: 1, from: 260, to: 72, bends: 2.4, attack: 0.002, falls: 3 })
      .hiss({ lasts: 0.16, loud: 0.7, pass: "band", from: 620, to: 240, q: 2.4, falls: 4 })
      .hiss({ at: 0.02, lasts: 0.4, loud: 0.1, pass: "low", from: 1500, to: 300 })
      .drive(1.8)
      .finish(),
  ),
  /** It lights, and off it goes. */
  rocket: once(0.62, () =>
    new Tape(1.5, 29)
      .hiss({ lasts: 0.14, loud: 0.9, pass: "low", from: 3200, to: 500, falls: 4 })
      .hiss({
        ...{ at: 0.04, lasts: 1.4, loud: 0.85, pass: "band", from: 900, to: 340, q: 0.9 },
        ...{ attack: 0.07, hold: 0.16, falls: 3.4 },
      })
      .hiss({ at: 0.04, lasts: 1.1, loud: 0.3, pass: "high", from: 3000, attack: 0.09, falls: 4 })
      .drive(1.6)
      .finish(),
  ),
  /** Nothing comes out. */
  empty: once(0.2, () =>
    new Tape(0.09, 31)
      .hiss({ lasts: 0.012, loud: 0.8, pass: "band", from: 2700, q: 2 })
      .ring({ lasts: 0.05, loud: 0.5, notes: [1840, 2960, 4210] })
      .finish(),
  ),
  /** Something else in their hands. */
  arms: once(0.16, () =>
    new Tape(0.24, 37)
      .hiss({ lasts: 0.05, loud: 0.4, pass: "band", from: 900, to: 1700, q: 1.3, attack: 0.015 })
      .hiss({ at: 0.09, lasts: 0.018, loud: 0.9, pass: "band", from: 2300, q: 2 })
      .ring({ at: 0.09, lasts: 0.09, loud: 0.4, notes: [1210, 2070, 3390] })
      .finish(),
  ),
  /** An arm or a bat through the air, and something that is thrown. */
  swing: once(0.16, () =>
    new Tape(0.24, 41)
      .hiss({ lasts: 0.2, loud: 1, pass: "band", from: 420, to: 1500, q: 1.7, attack: 0.09 })
      .finish(),
  ),
  /** A fist on somebody. */
  punch: once(0.42, () =>
    new Tape(0.24, 43)
      .hiss({ lasts: 0.035, loud: 0.9, pass: "band", from: 1500, to: 700, q: 1 })
      .tone({ lasts: 0.13, loud: 1, from: 190, to: 62, bends: 2.5, falls: 3.5 })
      .hiss({ lasts: 0.1, loud: 0.4, pass: "low", from: 700, to: 200 })
      .drive(1.8)
      .finish(),
  ),
  /** A bat on somebody. */
  whack: once(0.5, () =>
    new Tape(0.32, 47)
      .hiss({ lasts: 0.022, loud: 1, pass: "band", from: 2100, to: 1100, q: 1.2 })
      .ring({ lasts: 0.11, loud: 0.8, notes: [410, 690, 1130], spread: 0.02 })
      .tone({ lasts: 0.16, loud: 1, from: 165, to: 55, bends: 2.5, falls: 3.5 })
      .drive(1.7)
      .finish(),
  ),
  /** A bullet in somebody. */
  thud: once(0.28, () =>
    new Tape(0.16, 53)
      .hiss({ lasts: 0.07, loud: 1, pass: "low", from: 1300, to: 260, falls: 4 })
      .tone({ lasts: 0.09, loud: 0.7, from: 150, to: 70, bends: 2, falls: 3 })
      .finish(),
  ),
  /** A bullet on iron or stone, and off it flies. */
  ping: once(0.2, () =>
    new Tape(0.42, 59)
      .hiss({ lasts: 0.01, loud: 1, pass: "band", from: 3600, q: 1.4 })
      .ring({ lasts: 0.13, loud: 0.5, notes: [2310, 3470, 5230] })
      .tone({ at: 0.012, lasts: 0.36, loud: 0.32, from: 3900, to: 1500, bends: 1.4, falls: 4 })
      .finish(),
  ),
  blast: once(1, () => blast(2.6, 46, 61).finish()),
  /** Something small: a grenade, or a rocket in a shop. */
  boom: once(0.85, () => blast(1.5, 68, 67).finish()),
  /** Far away you only hear it roll through the streets. */
  rumble: once(0.55, () =>
    new Tape(3, 71)
      .hiss({ lasts: 2.8, loud: 1, pass: "low", from: 240, to: 60, attack: 0.07, falls: 3 })
      .tone({ lasts: 1.4, loud: 0.6, from: 62, to: 30, attack: 0.05, falls: 3 })
      .echo(0.2, 1.8, 0.7)
      .finish(),
  ),
  /** A bottle that breaks, and the fire that comes out of it. */
  molotov: once(0.6, () =>
    new Tape(1.1, 73)
      .ring({ lasts: 0.22, loud: 0.9, notes: [2650, 3720, 4910, 6330, 7480], spread: 0.05 })
      .hiss({ lasts: 0.03, loud: 0.8, pass: "high", from: 3200 })
      .hiss({
        ...{ at: 0.03, lasts: 1, loud: 1, pass: "low", from: 300, to: 1100 },
        ...{ attack: 0.14, falls: 4 },
      })
      .finish(),
  ),
  /** A grenade that hits the ground. */
  clink: once(0.24, () =>
    new Tape(0.42, 79)
      .ring({ lasts: 0.09, loud: 1, notes: [1130, 1890, 2740] })
      .ring({ at: 0.17, lasts: 0.07, loud: 0.5, notes: [1180, 1960, 2830] })
      .ring({ at: 0.28, lasts: 0.05, loud: 0.25, notes: [1240, 2050, 2900] })
      .finish(),
  ),
  /** Up it goes, screaming. */
  whistle: once(0.3, () =>
    new Tape(1, 83)
      .tone({ lasts: 0.95, loud: 1, from: 1100, to: 3300, wobble: [17, 0.03], attack: 0.05 })
      .hiss({ lasts: 0.9, loud: 0.3, pass: "high", from: 4200, attack: 0.05, falls: 3 })
      .finish(),
  ),
  /** And there it goes off in all colours. */
  party: once(0.55, () =>
    crackle(
      new Tape(1.5, 89)
        .tone({ lasts: 0.2, loud: 1, from: 150, to: 50, bends: 2, falls: 4 })
        .hiss({ lasts: 0.22, loud: 0.9, pass: "low", from: 3000, to: 400, falls: 5 })
        .drive(2),
      91,
      0.12,
      1.4,
      70,
      0.5,
    )
      .echo(0.09, 1.1, 0.25)
      .finish(),
  ),
  flame: round(0.4, () => fire(1.6, 0.9, 50, 97)),
  burning: round(0.3, () => fire(3.2, 0.4, 110, 101)),
  /** The barrels of a minigun, before the first bullet comes. */
  barrels: round(0.22, () =>
    new Tape(0.5, 103)
      .tone({ lasts: 0.5, loud: 0.5, shape: "saw", from: 220, cut: 1500, hold: 9, falls: 0 })
      .tone({ lasts: 0.5, loud: 0.4, shape: "square", from: 44, cut: 900, hold: 9, falls: 0 })
      .tone({ lasts: 0.5, loud: 0.2, from: 1320, hold: 9, falls: 0 })
      .loop(0.25, 0.9, true),
  ),
} as const satisfies Bank;
