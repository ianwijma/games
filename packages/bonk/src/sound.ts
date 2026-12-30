/**
 * What it sounds like: a soft hammer, a toy that squeaks, and a small band for the round on the beat. All made in code.
 *
 * A hit is heard at the tap and not when the hammer is down: a phone needs that time to bring the sound out.
 */
import { createDesk, type Heard as HeardOf, type Made, type Note, type Tones } from "@games/stage";
import type { Beat } from "./beat";
import type { Feel } from "./feel";
import type { Told } from "./round";
import { BEATS, PITCH } from "./tune";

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
    hz: (k: number, seed: number) => number,
    loud: (k: number) => number,
    shape: (turn: number, k: number) => number = (t) => Math.sin(t),
  ): Made =>
  (rate, seed) => {
    const out = new Float32Array(Math.ceil(seconds * rate));
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const k = i / out.length;
      turn += (hz(k, seed) * Math.PI * 2) / rate;
      out[i] = shape(turn, k) * loud(k);
    }
    return even(out);
  };
/** In at once and out slowly. */
const drop =
  (fast: number, attack = 0.02) =>
  (k: number) =>
    Math.min(1, k / attack) * Math.exp(-k * fast) * Math.min(1, (1 - k) * 12);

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
  /** He looks out of his hole. */
  peek: slide(
    0.09,
    (k) => 280 + 330 * k ** 0.7,
    (k) => Math.sin(k * Math.PI) ** 1.4,
  ),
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
      const s = i / rate;
      const k = s / 0.42;
      const hz = 430 + 190 * Math.sin(Math.min(1, k * 2.2) * Math.PI * 0.6) - 210 * k;
      turn += (hz * (1 + 0.012 * Math.sin(s * 40)) * Math.PI * 2) / rate;
      // From an open mouth to a round one: the high part of the voice goes.
      const bright = 1 - k * 0.85;
      let v = 0;
      for (let n = 1; n < 9; n++) {
        const f = (hz * n) / 1000;
        const mouth =
          1 / (1 + ((f - (0.55 + 0.45 * bright)) / 0.28) ** 2) +
          (0.6 * bright) / (1 + ((f - 1.35) / 0.3) ** 2);
        v += Math.sin(turn * n) * mouth;
      }
      out[i] = v * Math.min(1, k * 16) * (1 - k) ** 1.2;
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
  /** A bar of wood under a soft stick. At 1 it is the lowest hole. */
  mallet: {
    tones: [
      [220, 1, 0.16],
      [880, 0.3, 0.05],
      [2180, 0.12, 0.018],
    ],
    tick: [0.08, 0.004, 0.7],
  } as Tones,
};
export type Voice = keyof typeof VOICE;
export type Heard = HeardOf<Voice>;

const CURED: readonly Note[] = [
  { hz: 523, loud: 0.16, seconds: 0.1 },
  { hz: 659, after: 0.07, loud: 0.16, seconds: 0.1 },
  { hz: 784, after: 0.14, loud: 0.18, seconds: 0.2 },
];
const SHOCK: readonly Note[] = [
  { hz: 98, loud: 0.3, seconds: 0.16 },
  { hz: 1175, after: 0.03, loud: 0.09, seconds: 0.14 },
  { hz: 1568, after: 0.09, loud: 0.09, seconds: 0.2 },
];
const DONE: readonly Note[] = [392, 330, 262].map((hz, k) => ({
  hz,
  after: k * 0.13,
  loud: 0.2,
  seconds: 0.16,
}));

/** What you hear of all that happened. `chain`: the longer the row, the higher the bonk. */
export function heardOf(
  told: readonly Told[],
  feel: Feel,
  chain: number,
): { hits: Heard[]; notes: Note[] } {
  const hits: Heard[] = [];
  const notes: Note[] = [];
  const higher = 2 ** (Math.min(chain, 18) / 36);
  for (const one of told) {
    const x = "hole" in one ? ((one.hole % 3) - 1) * 9 : 0;
    const add = (what: Voice, loud: number, pitch?: number) => {
      if (loud > 0.01) hits.push({ what, loud, x, ...(pitch !== undefined && { pitch }) });
    };
    switch (one.what) {
      case "peek":
        add("peek", one.who === "nurse" ? 0.1 : 0.13, one.who === "nurse" ? 1.5 : 1);
        if (one.who === "chief") add("whistle", 0.16);
        break;
      case "bonk": {
        const harder = 1 + one.grade * 0.12;
        add("thud", feel.sound.thud * 0.9 * harder, 1);
        add("bonk", feel.sound.bonk * 0.85 * harder, higher);
        add("squeak", feel.sound.squeak * 0.5 * harder, higher);
        add("boing", feel.sound.boing * 0.42, higher);
        break;
      }
      case "helmet":
        add("clonk", 0.6);
        add("thud", feel.sound.thud * 0.5);
        break;
      case "ouch":
        add("ow", 0.62);
        add("thud", 0.4);
        break;
      case "whiff":
        add("whiff", 0.42);
        break;
      case "out":
        add("siren", 0.34);
        break;
      case "cured":
        notes.push(...CURED);
        break;
      case "shock":
        notes.push(...SHOCK);
        break;
      case "over":
        notes.push(...DONE);
        break;
    }
  }
  return { hits, notes };
}

export function createSound(options: { volume?: number; makeContext?: () => AudioContext } = {}) {
  let ctx: AudioContext | null = null;
  const makeContext = () => {
    ctx = options.makeContext?.() ?? new AudioContext({ latencyHint: "interactive" });
    return ctx;
  };
  const desk = createDesk<Voice>({
    voices: VOICE,
    volume: options.volume ?? 0.8,
    wide: 26,
    makeContext,
  });
  let band: ReturnType<typeof createBand> | null = null;
  return {
    /** From every tap and key, also when a finger goes up: an iPhone lets sound begin there. */
    tap: desk.tap,
    /** It can be heard from now on. A browser takes a moment for that after the first tap. */
    get ready() {
      return desk.on && ctx?.state === "running";
    },
    get on() {
      return desk.on;
    },
    set on(next: boolean) {
      desk.on = next;
    },
    play(told: readonly Told[], feel: Feel, chain: number, plan?: Beat) {
      if (told.length === 0) return;
      const { hits, notes } = heardOf(told, feel, chain);
      if (plan) {
        // On the beat every bonk is a note of the tune.
        for (const one of told) {
          if (one.what !== "bonk") continue;
          const pitch = (PITCH[one.hole] as number) / PITCH[0];
          hits.unshift({
            what: "mallet",
            loud: one.grade > 0 ? 0.85 : 0.4,
            x: ((one.hole % 3) - 1) * 9,
            pitch,
          });
        }
      }
      if (hits.length > 0) desk.hits((room) => hits.slice(0, room));
      if (notes.length > 0) desk.notes(notes);
    },
    notes: desk.notes,
    /** The band begins. After this `heard` says where the music is. */
    start(plan: Beat) {
      band?.stop();
      band = ctx && desk.on && ctx.state === "running" ? createBand(ctx, plan) : null;
    },
    stop() {
      band?.stop();
      band = null;
    },
    /** Seconds of the music that you hear right now, or null when nobody can hear it. Call it in every picture. */
    heard(): number | null {
      return band?.heard() ?? null;
    },
    dispose() {
      band?.stop();
      band = null;
      desk.dispose();
    },
  };
}
export type Sound = ReturnType<typeof createSound>;

/** Bass, fingers that snap and a brush, planned a little ahead on the clock of the sound itself. */
function createBand(ctx: AudioContext, plan: Beat) {
  const { beat, tune } = plan;
  const out = ctx.createGain();
  out.gain.value = 0.5;
  out.connect(ctx.destination);
  const begins = ctx.currentTime + 0.12;
  const total = plan.dues.length > 0 ? Math.ceil(plan.ends / beat) * 2 : 0;
  let half = 0;

  const bake = (make: Made, seed = 1) => {
    const samples = make(ctx.sampleRate, seed);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    return buffer;
  };
  const bass = bake(
    slide(
      0.5,
      () => 110,
      (k) => Math.min(1, k * 60) * Math.exp(-k * 4.4) * Math.min(1, (1 - k) * 8),
      (t, k) =>
        Math.sin(t) +
        0.45 * Math.exp(-k * 9) * Math.sin(t * 2) +
        0.2 * Math.exp(-k * 16) * Math.sin(t * 3),
    ),
  );
  const dusty =
    (seconds: number, soft: number, ring: number): Made =>
    (rate, seed) => {
      const samples = new Float32Array(Math.ceil(seconds * rate));
      const dust = noise(seed * 331);
      let [low, turn] = [0, 0];
      for (let i = 0; i < samples.length; i++) {
        const k = i / samples.length;
        const v = dust();
        low += (v - low) * soft;
        turn += (ring * Math.PI * 2) / rate;
        samples[i] = ((v - low) * 0.8 + (ring > 0 ? Math.sin(turn) * 0.9 : 0)) * Math.exp(-k * 7);
      }
      return even(samples);
    };
  const snap = bake(dusty(0.07, 0.5, 1850), 3);
  const brush = bake(dusty(0.05, 0.75, 0), 5);
  const tick = bake(dusty(0.05, 0.6, 990), 7);

  const play = (buffer: AudioBuffer, at: number, loud: number, rate = 1) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = loud;
    source.connect(gain).connect(out);
    source.start(at);
  };
  /** Which steps the bass takes in a bar: a walk that comes back. */
  const WALK = [1, 0, 1.5, 0, 1.782, 0, 1.5, 1.335];
  const plan_ = () => {
    // A quarter of a second ahead: a slow picture must not make a hole in the music.
    while (half < total && begins + (half * beat) / 2 < ctx.currentTime + 0.25) {
      const at = begins + (half * beat) / 2;
      const count = half / 2;
      const inTune = count - 4;
      if (inTune < 0) {
        if (half % 2 === 0) play(tick, at, 0.5, half === 0 ? 1.3 : 1);
      } else {
        const bar = Math.floor(inTune / BEATS);
        const low = tune.bass[bar];
        const place = Math.round((inTune - bar * BEATS) * 2);
        const step = WALK[place] ?? 0;
        if (low !== undefined && step > 0) play(bass, at, 0.62, (low / 110) * step);
        if (place % 4 === 2) play(snap, at, 0.5);
        play(brush, at, place % 2 === 0 ? 0.12 : 0.2);
      }
      half++;
    }
  };
  plan_();
  return {
    heard() {
      plan_();
      // What leaves the machine now was made a moment ago.
      return ctx.currentTime - begins - (ctx.outputLatency || ctx.baseLatency || 0);
    },
    stop() {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      setTimeout(() => out.disconnect(), 300);
    },
  };
}
