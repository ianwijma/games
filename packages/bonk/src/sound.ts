/**
 * What it sounds like: all those hammers on hollow heads, a nurse, a whistle and a siren. All made in code.
 *
 * A hit is heard at the tap and not when the hammer is down: a phone needs that time to bring the sound out.
 */
import { createDesk, type Heard as HeardOf, type Made, type Note, type Tones } from "@games/stage";
import type { Feel } from "./feel";
import type { Told } from "./round";

/** Noise that is the same every time. */
const noise = (seed: number) => {
  let a = seed | 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return (a >>> 0) / 2 ** 31 - 1;
  };
};
const even = (out: Float32Array<ArrayBuffer>, top = 0.9) => {
  const most = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0.001);
  for (let i = 0; i < out.length; i++) out[i] = ((out[i] as number) / most) * top;
  return out;
};
/** A tone that slides: `hz` and `loud` are asked with how far it is, from 0 to 1. `shape` makes it sharper. */
const slide =
  (
    seconds: number,
    hz: (k: number) => number,
    loud: (k: number) => number,
    shape: (turn: number, k: number) => number = (t) => Math.sin(t),
    top = 0.9,
  ): Made =>
  (rate) => {
    const out = new Float32Array(Math.ceil(seconds * rate));
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const k = i / out.length;
      turn += (hz(k) * Math.PI * 2) / rate;
      out[i] = shape(turn, k) * loud(k);
    }
    return even(out, top);
  };
/** In at once and out slowly. */
const drop =
  (fast: number, attack = 0.02) =>
  (k: number) =>
    Math.min(1, k / attack) * Math.exp(-k * fast) * Math.min(1, (1 - k) * 12);
/** Some of a voice: what an open or a round mouth lets through. `bright`: from 0, round, to 1, open. */
const mouth = (hz: number, turn: number, bright: number) => {
  let v = 0;
  for (let n = 1; n < 9; n++) {
    const f = (hz * n) / 1000;
    const low = 1 / (1 + ((f - (0.55 + 0.45 * bright)) / 0.28) ** 2);
    const high = (0.6 * bright) / (1 + ((f - 1.35) / 0.3) ** 2);
    v += Math.sin(turn * n) * (low + high);
  }
  return v;
};

export const VOICE = {
  /** Foam on something heavy. A phone cannot play what is that low, so it is bent: its higher part tells the ear what is below. */
  thud: slide(
    0.24,
    (k) => 74 + 150 * Math.exp(-k * 10),
    drop(5.2, 0.01),
    (t, k) => Math.tanh(Math.sin(t) * (1.4 + 3.4 * Math.exp(-k * 6))),
  ),
  /** A hollow head. It falls, as every cartoon knows. */
  bonk: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.3 * rate));
    const dust = noise(seed * 977);
    let [turn, soft] = [0, 0];
    for (let i = 0; i < out.length; i++) {
      const s = i / rate;
      turn += ((250 + 430 * Math.exp(-s * 26)) * Math.PI * 2) / rate;
      soft += (dust() - soft) * 0.35;
      out[i] =
        Math.sin(turn) * Math.exp(-s * 15) +
        0.42 * Math.sin(turn * 2.03) * Math.exp(-s * 24) +
        0.2 * Math.sin(turn * 3.4) * Math.exp(-s * 42) +
        0.5 * soft * Math.exp(-s * 190);
    }
    return even(out);
  }) as Made,
  /** A reed in a rubber toy: out goes the air, and a bit softer in again. */
  squeak: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.3 * rate));
    let turn = 0;
    const own = 1 + ((seed * 37) % 7) * 0.012;
    for (let i = 0; i < out.length; i++) {
      const s = i / rate;
      const [first, second] = [s / 0.11, (s - 0.15) / 0.1];
      const hz =
        first < 1
          ? 1010 + 640 * Math.sin(Math.min(1, first * 1.25) * Math.PI * 0.62)
          : 1240 - 330 * Math.max(0, second);
      const loud =
        first < 1
          ? Math.sin(Math.min(1, first) * Math.PI) ** 0.6
          : second > 0 && second < 1
            ? 0.32 * Math.sin(second * Math.PI)
            : 0;
      turn += (hz * own * (1 + 0.012 * Math.sin(s * 420)) * Math.PI * 2) / rate;
      out[i] =
        loud *
        (Math.sin(turn) +
          0.42 * Math.sin(turn * 2 + 0.6) +
          0.24 * Math.sin(turn * 3) +
          0.1 * Math.sin(turn * 5));
    }
    return even(out, 0.62);
  }) as Made,
  /** The rubber springs back. */
  boing: slide(
    0.42,
    (k) => 175 + 120 * k + 42 * Math.sin(k * 46) * (1 - k),
    (k) => Math.min(1, k * 14) * (1 - k) ** 1.8,
    (t) => Math.sin(t) + 0.35 * Math.sin(t * 2) + 0.12 * Math.sin(t * 3),
  ),
  /** A pan, or a sign: metal that goes on for a while. */
  clang: {
    tones: [
      [640, 0.6, 0.16],
      [1010, 0.5, 0.12],
      [1730, 0.4, 0.09],
      [2660, 0.25, 0.05],
      [3890, 0.12, 0.03],
    ],
    tick: [0.2, 0.002, 0.2],
  } as Tones,
  /** Bread of last week breaks: a lot of little snaps. */
  crunch: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.2 * rate));
    const dust = noise(seed * 613);
    let [low, next, loud] = [0, 0, 0];
    for (let i = 0; i < out.length; i++) {
      const s = i / rate;
      if (i >= next) {
        loud = (0.4 + Math.abs(dust())) * Math.exp(-s * 13);
        next = i + rate * (0.003 + Math.abs(dust()) * 0.012);
      }
      loud *= 1 - 260 / rate;
      const v = dust();
      low += (v - low) * 0.42;
      out[i] = (v - low * 0.5) * loud + 0.5 * Math.sin(s * 2 * Math.PI * 420) * Math.exp(-s * 60);
    }
    return even(out);
  }) as Made,
  /** Something wet and flat. */
  slap: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.2 * rate));
    const dust = noise(seed * 419);
    let [low, lower, turn] = [0, 0, 0];
    for (let i = 0; i < out.length; i++) {
      const s = i / rate;
      low += (dust() - low) * (0.5 * Math.exp(-s * 20) + 0.06);
      lower += (low - lower) * 0.05;
      turn += ((310 + 260 * Math.exp(-s * 40)) * Math.PI * 2) / rate;
      const fades = Math.min(1, (0.2 - s) * 40);
      out[i] =
        ((low - lower) * Math.exp(-s * 24) + 0.35 * Math.sin(turn) * Math.exp(-s * 30)) * fades;
    }
    return even(out);
  }) as Made,
  /** Hard wood on a hollow head. */
  knock: {
    tones: [
      [430, 0.9, 0.035],
      [860, 0.45, 0.022],
      [1390, 0.35, 0.014],
      [2240, 0.15, 0.008],
    ],
    tick: [0.25, 0.002, 0.5],
  } as Tones,
  /** It is a duck. */
  quack: slide(
    0.2,
    (k) => 390 - 110 * k + 22 * Math.sin(k * 60),
    (k) => Math.min(1, k * 22) * (1 - k) ** 0.9,
    (t, k) => {
      let v = 0;
      for (let n = 1; n < 12; n++) v += Math.sin(t * n) / (1 + ((n - 3.4 + k) / 1.5) ** 2);
      return Math.tanh(v * 1.4);
    },
    0.7,
  ),
  /** Gold rings, and is glad about it. */
  chime: {
    tones: [
      [1046, 0.6, 0.2],
      [1568, 0.4, 0.17],
      [2637, 0.25, 0.1],
      [4186, 0.1, 0.05],
    ],
    tick: [0.05, 0.002, 0.3],
  } as Tones,
  /** Rubber lets go of a bald head. */
  pop: slide(
    0.13,
    (k) => 230 + 900 * k ** 2.4,
    (k) => Math.min(1, k * 30) * (0.35 + 0.65 * k) * Math.min(1, (1 - k) * 9),
    (t) => Math.sin(t) + 0.3 * Math.sin(t * 2),
  ),
  /** A chicken of rubber is a duck that is in more of a hurry. */
  squawk: slide(
    0.3,
    (k) =>
      640 +
      430 * Math.sin(Math.min(1, k * 1.7) * Math.PI * 0.75) -
      260 * k +
      26 * Math.sin(k * 150),
    (k) => Math.min(1, k * 26) * (1 - k) ** 0.7,
    (t, k) => {
      let v = 0;
      for (let n = 1; n < 9; n++) v += Math.sin(t * n) / (1 + ((n - 2.2 + k * 0.8) / 1.1) ** 2);
      return Math.tanh(v * 1.5);
    },
    0.62,
  ),
  /** Feathers: only air. */
  poof: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.26 * rate));
    const dust = noise(seed * 281);
    let [low, lower] = [0, 0];
    for (let i = 0; i < out.length; i++) {
      const s = i / rate;
      low += (dust() - low) * (0.09 + 0.3 * Math.exp(-s * 34));
      lower += (low - lower) * 0.02;
      out[i] =
        (low - lower) * Math.min(1, s * 220) * Math.exp(-s * 15) * Math.min(1, (0.26 - s) * 30);
    }
    return even(out, 0.8);
  }) as Made,
  /** Three strings that nobody tuned. Each is a bit of noise that goes round and gets softer. */
  twang: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.62 * rate));
    const dust = noise(seed * 157);
    for (const [k, hz] of [196, 293, 371].entries()) {
      const line = Float32Array.from({ length: Math.round(rate / hz) }, dust);
      const from = Math.round(k * 0.012 * rate);
      for (let i = from; i < out.length; i++) {
        const at = (i - from) % line.length;
        const v = line[at] as number;
        line[at] = (v + (line[(at + 1) % line.length] as number)) * 0.497;
        out[i] = (out[i] as number) + v;
      }
    }
    return even(out.map((v, i) => v * Math.min(1, (1 - i / out.length) * 3)));
  }) as Made,
  /**
   * A bell of a church, and it is his head that it hits. As `Tones` it would go on for seconds, and that takes a while to work
   * out: here every next sample follows from the two before it.
   */
  dong: ((rate) => {
    const out = new Float32Array(Math.ceil(0.78 * rate));
    for (const [hz, loud, seconds] of [
      [392, 0.5, 0.34],
      [466, 0.36, 0.26],
      [588, 0.24, 0.2],
      [784, 0.42, 0.24],
      [1178, 0.2, 0.12],
      [1960, 0.12, 0.06],
    ] as const) {
      const [turn, less] = [(hz * Math.PI * 2) / rate, Math.exp(-1 / (seconds * rate))];
      const [a, b] = [2 * less * Math.cos(turn), less * less];
      let last = 0;
      let before = -(loud * Math.sin(turn)) / less;
      for (let i = 0; i < out.length; i++) {
        out[i] = (out[i] as number) + last;
        const next = a * last - b * before;
        before = last;
        last = next;
      }
    }
    return even(out.map((v, i) => v * Math.min(1, (1 - i / out.length) * 2.5)));
  }) as Made,
  /** It breaks, and all of it was water. */
  splash: ((rate, seed) => {
    const out = new Float32Array(Math.ceil(0.34 * rate));
    const dust = noise(seed * 739);
    let [low, lower, turn] = [0, 0, 0];
    for (let i = 0; i < out.length; i++) {
      const s = i / rate;
      low += (dust() - low) * (0.62 * Math.exp(-s * 9) + 0.04);
      lower += (low - lower) * 0.06;
      // Drops: every one of them goes up at its end.
      const each = (s * 21) % 1;
      turn += ((340 + 520 * each ** 2 + 90 * Math.floor(s * 21)) * Math.PI * 2) / rate;
      const wet = Math.sin(each * Math.PI) ** 2 * Math.exp(-s * 8) * 0.4 * Math.min(1, s * 14);
      const crack = Math.sin(s * Math.PI * 2 * 250) * Math.exp(-s * 45);
      out[i] =
        ((low - lower) * 1.5 * Math.exp(-s * 13) + Math.sin(turn) * wet + 0.5 * crack) *
        Math.min(1, (0.34 - s) * 30);
    }
    return even(out);
  }) as Made,
  /** He looks out of his hole. */
  peek: slide(
    0.09,
    (k) => 280 + 330 * k ** 0.7,
    (k) => Math.sin(k * Math.PI) ** 1.4,
  ),
  /** And she hums, so you know it is her without looking. */
  hum: ((rate) => {
    const out = new Float32Array(Math.ceil(0.44 * rate));
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const k = i / out.length;
      const hz = k < 0.45 ? 523 : 659;
      turn += (hz * (1 + 0.008 * Math.sin(k * 90)) * Math.PI * 2) / rate;
      const note = k < 0.45 ? k / 0.45 : (k - 0.45) / 0.55;
      out[i] = mouth(hz, turn, 0.15) * Math.sin(Math.min(1, note) * Math.PI) ** 0.5;
    }
    return even(out, 0.6);
  }) as Made,
  /** A helmet: something hard, and hollow. */
  clonk: {
    tones: [
      [520, 0.7, 0.05],
      [1180, 0.5, 0.035],
      [1910, 0.3, 0.02],
      [268, 0.5, 0.04],
    ],
    tick: [0.25, 0.003, 0.4],
  } as Tones,
  /** Only the deck. */
  whiff: {
    tones: [
      [148, 0.8, 0.03],
      [385, 0.45, 0.02],
    ],
    tick: [0.2, 0.012, 0.85],
  } as Tones,
  /** That was the nurse. */
  ow: ((rate) => {
    const out = new Float32Array(Math.ceil(0.42 * rate));
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const k = i / out.length;
      const hz = 430 + 190 * Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.6) - 210 * k;
      turn += (hz * (1 + 0.012 * Math.sin((i / rate) * 40)) * Math.PI * 2) / rate;
      // From an open mouth to a round one: the high part of the voice goes.
      out[i] = mouth(hz, turn, 1 - k * 0.85) * Math.min(1, k * 16) * (1 - k) ** 1.2;
    }
    return even(out, 0.75);
  }) as Made,
  /** Two tones, up and down: he is out. */
  siren: slide(
    0.7,
    (k) => (Math.floor(k * 4) % 2 === 0 ? 660 : 495),
    (k) => Math.min(1, k * 20) * (1 - k) ** 0.8,
    (t) => Math.tanh(Math.sin(t) * 2.2),
  ),
  /** The whistle of the chief, with a pea in it. */
  whistle: slide(
    0.34,
    (k) => 2150 + 130 * Math.sin(k * 74) + 60 * k,
    (k) => Math.min(1, k * 16) * Math.min(1, (1 - k) * 9) * (0.72 + 0.28 * Math.sin(k * 74)),
  ),
  /** The big one falls out of the sky, and lands. */
  falls: slide(
    0.32,
    (k) => 1150 - 820 * k ** 0.8,
    (k) => Math.min(1, k * 8) * Math.min(1, (1 - k) * 14) * (0.35 + 0.65 * k),
    (t) => Math.sin(t) + 0.25 * Math.sin(t * 2),
  ),
};
export type Voice = keyof typeof VOICE;
export type Heard = HeardOf<Voice>;

const tune = (list: readonly number[], each: number, loud: number, seconds: number): Note[] =>
  list.map((hz, k) => ({ hz, after: k * each, loud, seconds }));
const CURED = tune([523, 659, 784], 0.07, 0.17, 0.13);
const SHOCK: readonly Note[] = [
  { hz: 98, loud: 0.3, seconds: 0.16 },
  { hz: 1175, after: 0.03, loud: 0.09, seconds: 0.14 },
  { hz: 1568, after: 0.09, loud: 0.09, seconds: 0.2 },
];
const FULL = tune([784, 988, 1175, 1568], 0.06, 0.14, 0.12);
const FASTER = tune([659, 659], 0.11, 0.1, 0.07);
const DONE = tune([392, 330, 262], 0.13, 0.2, 0.16);
/** Of the game around it: a record, a goal, something new on the shelf. */
const TUNES = {
  best: tune([523, 659, 784, 1047, 784, 1047], 0.09, 0.17, 0.16),
  goal: tune([880, 1175], 0.08, 0.13, 0.12),
  new: tune([440, 554, 659, 880], 0.1, 0.16, 0.2),
} as const;
export type Tune = keyof typeof TUNES;
/** When the big one lands, in seconds after the tap. A bit before the picture, as with every hit. */
const LANDS = 0.26;

/** What you hear of all that happened. `row`: the more in a row, the higher the bonk. */
export function heardOf(
  told: readonly Told[],
  feel: Feel,
  row: number,
): { hits: Heard[]; notes: Note[]; later: Heard[] } {
  const hits: Heard[] = [];
  const notes: Note[] = [];
  const later: Heard[] = [];
  const higher = 2 ** (Math.min(row, 18) / 36);
  for (const one of told) {
    const x = "hole" in one ? ((one.hole % 3) - 1) * 9 : 0;
    const add = (what: Voice, loud: number, pitch?: number) =>
      hits.push({ what, loud: Math.min(1, loud), x, ...(pitch !== undefined && { pitch }) });
    switch (one.what) {
      case "peek":
        if (one.who === "nurse") add("hum", 0.3);
        else add("peek", 0.12);
        if (one.who === "chief") add("whistle", 0.16);
        break;
      case "bonk": {
        const harder = 1 + one.grade * 0.12;
        for (const [voice, loud] of Object.entries(feel.sound) as [Voice, number][])
          add(voice, loud * harder, voice === "thud" ? 1 : higher);
        break;
      }
      case "helmet":
        add("clonk", 0.6);
        add("thud", (feel.sound.thud ?? 0.4) * 0.5);
        break;
      case "ouch":
        add("ow", 0.6);
        add("thud", 0.4);
        break;
      case "whiff":
        add("whiff", 0.42);
        break;
      case "out":
        add("siren", 0.32);
        break;
      case "slam":
        add("falls", 0.3);
        later.push({ what: "thud", loud: 1, x: 0, pitch: 0.72 }, { what: "thud", loud: 0.9, x: 0 });
        for (const [voice, loud] of Object.entries(feel.sound) as [Voice, number][])
          if (voice !== "thud") later.push({ what: voice, loud, x: 0, pitch: 0.8 });
        break;
      case "cured":
        notes.push(...CURED);
        break;
      case "shock":
        notes.push(...SHOCK);
        break;
      case "full":
        notes.push(...FULL);
        break;
      case "wave":
        notes.push(...FASTER);
        break;
      case "over":
        notes.push(...DONE);
        break;
    }
  }
  return { hits, notes, later };
}

export function createSound(options: { volume?: number; makeContext?: () => AudioContext } = {}) {
  const { volume = 0.8, makeContext = () => new AudioContext({ latencyHint: "interactive" }) } =
    options;
  const desk = createDesk<Voice>({ voices: VOICE, volume, wide: 26, makeContext });
  const timers = new Set<ReturnType<typeof setTimeout>>();
  return {
    /** From every tap and key, also when a finger goes up: an iPhone lets sound begin there. */
    tap: desk.tap,
    get on() {
      return desk.on;
    },
    set on(next: boolean) {
      desk.on = next;
    },
    play(told: readonly Told[], feel: Feel, row: number) {
      if (told.length === 0) return;
      const { hits, notes, later } = heardOf(told, feel, row);
      if (hits.length > 0) desk.hits((room) => hits.slice(0, room));
      if (notes.length > 0) desk.notes(notes);
      if (later.length === 0) return;
      const timer = setTimeout(() => {
        timers.delete(timer);
        desk.hits((room) => later.slice(0, room));
      }, LANDS * 1000);
      timers.add(timer);
    },
    tune: (name: Tune) => desk.notes(TUNES[name]),
    dispose() {
      for (const timer of timers) clearTimeout(timer);
      desk.dispose();
    },
  };
}
export type Sound = ReturnType<typeof createSound>;
