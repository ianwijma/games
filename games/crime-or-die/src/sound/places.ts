/** People, animals, and what a place sounds like when nothing happens. */
import { Dice, Tape, type Vowel } from "./dsp";
import { bubbles, deep, drops, drumming, howl, hum } from "./soft";
import { type Bank, once, round } from "./sound";

/** What somebody shouts. `head`: a woman or a child has a smaller one. */
const shout = (
  lasts: number,
  pitch: readonly number[],
  says: readonly Vowel[],
  { head = 1, breath = 0.14, falls = 3, seed = 401, attack = 0.03 } = {},
) =>
  new Tape(lasts + 0.35, seed)
    .voice({ lasts, loud: 1, pitch, says, head, breath, attack, hold: lasts * 0.35, falls })
    .drive(1.5)
    .room(0.35, 0.22)
    .finish();

/** Louder and softer without any pattern, but the same at both ends. */
function gusts(data: Float32Array, deep: number, waves: readonly number[]): Float32Array {
  for (let i = 0; i < data.length; i++) {
    const at = (i / data.length) * Math.PI * 2;
    const sum = waves.reduce((all, times, k) => all + Math.sin(at * times + k * 1.9), 0);
    data[i] = (data[i] ?? 0) * (1 - deep * (0.5 + (0.5 * sum) / waves.length));
  }
  return data;
}

/** One bird: a few quick notes that bend. */
function bird(tape: Tape, dice: Dice, at: number) {
  const [low, notes] = [dice.of(2300, 4600), 2 + Math.floor(dice.next() * 5)];
  const [loud, every] = [dice.of(0.15, 0.6), dice.of(0.07, 0.15)];
  const up = dice.next() < 0.5;
  for (let n = 0; n < notes; n++) {
    const from = low * dice.of(0.92, 1.12);
    const own = { at: at + n * every, lasts: every * 0.75, loud, falls: 1.5, attack: 0.01 };
    tape.tone({ ...own, from, to: from * (up ? 1.24 : 0.8), wobble: [31, 0.02] });
  }
}
/** Many people at once, of whom nobody can be understood. */
function talk(seconds: number, many: number, seed: number, low = 1): Tape {
  const dice = new Dice(seed);
  const all: readonly Vowel[] = ["a", "e", "i", "o", "u"];
  const tape = new Tape(seconds * 1.25, seed);
  for (let who = 0; who < many; who++) {
    const own = dice.of(95, 235) * low;
    const head = own > 160 ? 1.16 : 1;
    let at = dice.of(-0.4, 0.4);
    while (at < seconds * 1.25) {
      const lasts = dice.of(0.09, 0.26);
      const say = () => all[Math.floor(dice.next() * 5)] ?? "a";
      const pitch = [own * dice.of(0.88, 1.2), own * dice.of(0.82, 1.1)];
      const loud = dice.of(0.2, 1);
      tape.voice({ at, lasts, loud, pitch, says: [say(), say()], head, falls: 2, attack: 0.03 });
      // Now and then somebody waits for an answer.
      at += lasts * dice.of(0.9, 1.3) + (dice.next() < 0.16 ? dice.of(0.3, 1.1) : 0);
    }
  }
  return tape;
}

export const PLACES = {
  // What people say.
  hey: once(0.34, () => shout(0.32, [150, 205, 160], ["e", "e", "i"])),
  heyHigh: once(0.32, () => shout(0.3, [270, 350, 280], ["e", "e", "i"], { head: 1.17 })),
  oi: once(0.36, () => shout(0.36, [140, 170, 215], ["o", "o", "i"], { seed: 409 })),
  what: once(0.32, () => shout(0.34, [160, 220, 250], ["u", "o", "a"], { seed: 419 })),
  scream: once(0.36, () =>
    shout(0.8, [430, 720, 690, 520], ["a", "a", "a", "e"], { head: 1.2, breath: 0.2, seed: 421 }),
  ),
  screamLow: once(0.38, () =>
    shout(0.7, [240, 390, 370, 250], ["a", "a", "a", "o"], { breath: 0.2, seed: 431 }),
  ),
  shriek: once(0.36, () =>
    shout(1.1, [620, 980, 940, 860, 640], ["i", "a", "a", "i", "e"], { head: 1.24, seed: 415 }),
  ),
  yell: once(0.4, () =>
    shout(0.9, [260, 420, 440, 400, 300], ["o", "a", "a", "a", "u"], { breath: 0.18, seed: 417 }),
  ),
  /** Nobody understands more of it than that they want somebody to come. */
  help: once(0.4, () =>
    shout(0.55, [300, 520, 560, 380], ["e", "e", "e", "u"], { head: 1.12, seed: 423 }),
  ),
  helpLow: once(0.42, () =>
    shout(0.55, [170, 290, 310, 200], ["e", "e", "e", "u"], { breath: 0.2, seed: 427 }),
  ),
  /** Many people at once who run for their life. */
  uproar: round(0.3, () => {
    const seconds = 5;
    const [tape, dice] = [new Tape(seconds * 1.2, 435), new Dice(437)];
    const all: readonly Vowel[] = ["a", "a", "e", "i", "o"];
    for (let n = 0; n < 34; n++) {
      const high = dice.next() < 0.6;
      const from = high ? dice.of(420, 820) : dice.of(200, 330);
      const say = () => all[Math.floor(dice.next() * all.length)] ?? "a";
      const lasts = dice.of(0.35, 1.1);
      tape.voice({
        ...{ at: dice.of(0, seconds * 1.2 - 1.1), lasts, loud: 0.15 + 0.85 * dice.next() ** 2 },
        ...{ pitch: [from * 0.7, from * dice.of(1, 1.25), from, from * 0.7], says: [say(), say()] },
        ...{ head: high ? 1.18 : 1, attack: 0.05, hold: lasts * 0.4, falls: 2 },
      });
    }
    return tape.drive(1.2).room(0.8, 0.5).through("low", 3200).loop(seconds);
  }),
  /** It hurts. Whoever plays. */
  ow: once(0.4, () => shout(0.24, [210, 180, 120], ["a", "o", "u"], { breath: 0.3, seed: 433 })),
  uh: once(0.36, () => shout(0.18, [165, 120], ["o", "u"], { breath: 0.4, seed: 439 })),
  /** An officer. */
  halt: once(0.42, () =>
    new Tape(0.95, 443)
      .voice({
        ...{ lasts: 0.5, loud: 1, pitch: [175, 215, 150], says: ["a", "a", "o"], attack: 0.02 },
        ...{ breath: 0.2, hold: 0.2, falls: 3 },
      })
      .drive(3)
      .through("band", 1300, 0.6)
      .echo(0.09, 0.8, 0.22)
      .finish(),
  ),
  /** The radio of an officer. */
  static: once(0.2, () =>
    new Tape(0.75, 449)
      .hiss({ lasts: 0.05, loud: 0.9, pass: "band", from: 2300 })
      .voice({ at: 0.08, lasts: 0.16, loud: 0.8, pitch: [130, 140], says: ["o", "e"] })
      .voice({ at: 0.26, lasts: 0.12, loud: 0.8, pitch: [135, 125], says: ["i", "a"] })
      .voice({ at: 0.4, lasts: 0.17, loud: 0.8, pitch: [128, 110], says: ["u", "e"] })
      .hiss({ lasts: 0.6, loud: 0.12, pass: "band", from: 1900, hold: 0.6 })
      .hiss({ at: 0.6, lasts: 0.09, loud: 0.8, pass: "band", from: 2100 })
      .drive(3)
      .through("band", 1700, 0.8)
      .finish(),
  ),
  bark: once(0.4, () =>
    new Tape(0.42, 457)
      .voice({ lasts: 0.1, loud: 1, pitch: [330, 460, 260], says: ["a", "o"], breath: 0.4 })
      .voice({ at: 0.2, lasts: 0.11, loud: 0.9, pitch: [310, 430, 240], says: ["a", "o"] })
      .drive(3)
      .finish(),
  ),
  gull: once(0.24, () =>
    new Tape(1.4, 461)
      .tone({ lasts: 0.34, loud: 0.7, shape: "saw", from: 1250, to: 820, cut: 3600, attack: 0.05 })
      .tone({ at: 0.4, lasts: 0.26, loud: 0.6, shape: "saw", from: 1300, to: 880, cut: 3600 })
      .tone({ at: 0.72, lasts: 0.3, loud: 0.5, shape: "saw", from: 1220, to: 780, cut: 3600 })
      .room(0.7, 0.3)
      .finish(),
  ),
  thunder: once(0.7, () =>
    new Tape(5, 463)
      .hiss({ lasts: 0.4, loud: 0.8, pass: "low", from: 2400, to: 300, attack: 0.02, falls: 3 })
      .hiss({ at: 0.1, lasts: 4.7, loud: 1, pass: "low", from: 210, to: 55, attack: 0.3, falls: 3 })
      .hiss({ at: 0.9, lasts: 2.4, loud: 0.7, pass: "low", from: 160, to: 60, attack: 0.5 })
      .hiss({ at: 2, lasts: 2.6, loud: 0.5, pass: "low", from: 130, to: 50, attack: 0.6 })
      .drive(1.5)
      .finish(),
  ),

  // What goes on and on.
  /** The city, far away: a hum you rather feel than hear, and now and then a horn or a gate some streets further. */
  city: round(0.13, () => {
    const seconds = 10;
    const [tape, dice] = [new Tape(seconds, 467), new Dice(469)];
    for (let n = 0; n < 4; n++) {
      const [at, from] = [0.4 + n * 2.2 + dice.of(0, 1), dice.of(290, 440)];
      const own = { lasts: dice.of(0.16, 0.5), loud: dice.of(0.1, 0.2), attack: 0.03, hold: 0.1 };
      for (const up of [1, 1.26]) {
        tape.tone({ at, ...own, shape: "square", from: from * up, cut: 700, falls: 2 });
      }
    }
    for (let n = 0; n < 5; n++) {
      const [at, loud] = [dice.of(0.2, seconds - 1.8), dice.of(0.05, 0.12)];
      tape.ring({ at, lasts: 0.4, loud, notes: [310, 470, 820], spread: 0.1 });
    }
    tape.room(1.1, 0.9).through("low", 900);
    // Louder and softer, and at both ends the same.
    const low = hum(seconds, [
      [49, 0.3],
      [73.5, 0.16],
      [98, 0.08],
    ]);
    return new Tape(seconds)
      .lay(gusts(low.data, 0.5, [1, 2, 5]))
      .lay(tape)
      .finishLoop();
  }),
  /** Waves that roll in and run back, and water that laps against the quay all the time. */
  sea: round(0.26, () => {
    const seconds = 9;
    const roll = (u: number, k: number, off: number) =>
      (0.5 - 0.5 * Math.cos((u * k + off) * TAU)) ** 3;
    const wave = (u: number) => Math.min(1, 0.7 * roll(u, 2, 0.1) + 0.45 * roll(u, 3, 0.6));
    const data = deep(seconds, 479, 1.3, { loud: 1, pass: "low", from: 210, q: 0.6 }).loop(seconds);
    for (let i = 0; i < data.length; i++) data[i] = (data[i] ?? 0) * (0.1 + wave(i / data.length));
    const laps = bubbles(seconds, 40, 481, [190, 620], (u) => 0.25 + 0.75 * wave(u));
    return new Tape(seconds).lay(data, 0.75).lay(laps.finish(), 0.5).finishLoop();
  }),
  wind: round(0.17, () => howl(9, 6, 487).finishLoop()),
  rain: round(0.34, () => drops(6, 95, 491).finish()),
  /** The same for who sits in a car. */
  roof: round(0.3, () => drumming(6, 42, 503).finish()),
  birds: round(0.13, () => {
    const seconds = 11;
    const tape = new Tape(seconds, 503);
    const dice = new Dice(509);
    for (let n = 0; n < 17; n++) bird(tape, dice, dice.of(0.05, seconds - 1.3));
    return tape.room(0.8, 0.35).finish();
  }),
  crickets: round(0.075, () => {
    const seconds = 4;
    const tape = new Tape(seconds, 521);
    for (const [hertz, every, off, loud] of [
      [4300, 0.5, 0, 0.7],
      [4650, 0.8, 0.22, 0.5],
      [3950, 1, 0.41, 0.4],
    ] as const) {
      for (let at = off; at < seconds - 0.2; at += every) {
        for (let n = 0; n < 4; n++) {
          const own = { lasts: 0.026, loud, from: hertz, attack: 0.006, falls: 2 };
          tape.tone({ at: at + n * 0.033, ...own });
        }
      }
    }
    return tape.finish();
  }),
  /** People in a shop or a station. */
  crowd: round(0.17, () => {
    const seconds = 8;
    return talk(seconds, 13, 523).through("low", 1500).room(0.9, 0.6).loop(seconds);
  }),
  /** Trucks that back up and cranes, somewhere behind the containers. */
  harbour: round(0.15, () => {
    const seconds = 9;
    const tape = new Tape(seconds * 1.2, 541);
    const dice = new Dice(547);
    for (let n = 0; n < 6; n++) {
      const [at, loud] = [dice.of(0.2, seconds - 1.5), dice.of(0.05, 0.16)];
      tape.ring({ at, lasts: 1.2, loud, notes: [173, 291, 467, 713], spread: 0.06 });
    }
    for (let n = 0; n < 5; n++) {
      tape.tone({ at: 4.4 + n * 0.62, lasts: 0.3, loud: 0.035, from: 1180, hold: 0.25 });
    }
    return tape.room(1.2, 0.8).loop(seconds);
  }),
  /** Machines that hope that somebody sits down. */
  casino: round(0.15, () => {
    const seconds = 8;
    const tape = new Tape(seconds, 557);
    const dice = new Dice(563);
    const scale = [72, 74, 76, 79, 81, 84, 86, 88];
    for (let n = 0; n < 34; n++) {
      let at = dice.of(0, seconds - 0.7);
      const [loud, up] = [dice.of(0.08, 0.35), Math.floor(dice.next() * 4)];
      for (let k = 0; k < 3; k++) {
        const from = 440 * 2 ** (((scale[(up + k * 2) % 8] ?? 72) - 69) / 12);
        tape.tone({ at, lasts: 0.2, loud, from, shape: "triangle", falls: 4 });
        at += 0.08;
      }
    }
    return tape.room(0.7, 0.6).finish();
  }),
  /** Below the street. */
  metro: round(0.18, () => {
    const tape = deep(6, 569, 1.3, { loud: 1, pass: "low", from: 110 });
    return gusts(tape.loop(6), 0.5, [1, 2, 3]);
  }),
} as const satisfies Bank;

const TAU = Math.PI * 2;
