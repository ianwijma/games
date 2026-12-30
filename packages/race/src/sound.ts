/**
 * What tin toys sound like. No sound files: hits are tones that die out, and the rest is worked out as samples. Every
 * tick is a foot that really comes down, so a race can be followed with your eyes shut. Pure.
 */
import type { Made, Note, Tones } from "@games/stage";

const { PI, exp, floor, max, min, sin } = Math;

const noise = (seed: number) => {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 31 - 1;
  };
};
/** Samples from what they are at every second, as loud as they may be. */
function make(rate: number, seconds: number, at: (t: number, i: number) => number) {
  const out = new Float32Array(floor(rate * seconds));
  let top = 0.001;
  for (let i = 0; i < out.length; i++) {
    const v = at(i / rate, i);
    out[i] = v;
    top = max(top, Math.abs(v));
  }
  for (let i = 0; i < out.length; i++) out[i] = ((out[i] as number) / top) * 0.9;
  return out;
}

/** A tin foot on a board: thin, dry, and gone at once. */
const step: Tones = {
  tones: [
    [1320, 0.55, 0.007],
    [2480, 0.5, 0.005],
    [3890, 0.35, 0.004],
    [5600, 0.2, 0.003],
  ],
  tick: [0.5, 0.0016, 0.2],
};
/** The whole toy on its nose: tin plate that rings, with everything loose in it. */
const fall: Tones = {
  tones: [
    [318, 0.8, 0.03],
    [742, 0.8, 0.055],
    [1190, 0.65, 0.07],
    [1874, 0.55, 0.06],
    [2790, 0.45, 0.045],
    [4210, 0.3, 0.03],
  ],
  tick: [0.9, 0.012, 0.15],
};
/** One tooth of the ratchet when the key turns. */
const tooth: Tones = {
  tones: [
    [1750, 0.5, 0.006],
    [3150, 0.7, 0.005],
    [4700, 0.4, 0.004],
  ],
  tick: [0.8, 0.0012, 0.05],
};
const bell: Tones = {
  tones: [
    [1568, 0.8, 0.35],
    [3140, 0.5, 0.22],
    [4330, 0.45, 0.16],
    [6700, 0.2, 0.08],
  ],
  tick: [0.35, 0.002, 0.1],
};
/** The gate of the start. */
const gate: Tones = {
  tones: [
    [190, 1, 0.03],
    [410, 0.6, 0.022],
    [980, 0.35, 0.012],
  ],
  tick: [0.7, 0.006, 0.4],
};
/** A glass marble that rolls away. */
const marble: Tones = {
  tones: [
    [3300, 0.7, 0.012],
    [5250, 0.5, 0.009],
  ],
  tick: [0.3, 0.001, 0.1],
};

const splash: Made = (rate, seed) => {
  const luck = noise(seed + 3);
  let [soft, softer] = [0, 0];
  return make(rate, 0.34, (t) => {
    soft += (luck() - soft) * (0.5 * exp(-t * 5) + 0.06);
    softer += (soft - softer) * 0.6;
    return (
      (soft - softer * 0.4) * exp(-t * 11) +
      0.25 * sin(2 * PI * (420 + 1500 * t) * t) * exp(-t * 26)
    );
  });
};
/** A foot that slides away: a short whistle upwards. */
const slip: Made = (rate) =>
  make(rate, 0.26, (t) => sin(2 * PI * (520 * t + 3100 * t * t)) * min(1, t * 60) * exp(-t * 7));
/** The spring lets go. */
const twang: Made = (rate, seed) => {
  const luck = noise(seed + 9);
  return make(rate, 0.9, (t) => {
    const wobble = 1 + 0.18 * sin(2 * PI * 13 * t) * exp(-t * 2);
    const hz = (210 + 520 * exp(-t * 9)) * wobble;
    return (
      (sin(2 * PI * hz * t) +
        0.6 * sin(2 * PI * hz * 2.7 * t) +
        0.35 * sin(2 * PI * hz * 5.1 * t)) *
        exp(-t * 4.5) +
      luck() * 0.5 * exp(-t * 60)
    );
  });
};
/** Tin that is about to give way. */
const creak: Made = (rate, seed) =>
  make(rate, 0.2, (t) => {
    const saw = ((t * (118 + seed * 9 + 160 * t)) % 1) * 2 - 1;
    return saw * sin(2 * PI * 940 * t) * min(1, t * 50) * exp(-t * 12);
  });
const whistle: Made = (rate) =>
  make(rate, 0.62, (t) => {
    const trill = 0.55 + 0.45 * sin(2 * PI * 31 * t);
    const on = min(1, t * 40) * min(1, (0.62 - t) * 14);
    return (sin(2 * PI * 2320 * t) + 0.7 * sin(2 * PI * 2475 * t)) * trill * on;
  });
const horn: Made = (rate) =>
  make(rate, 0.5, (t) => {
    const on = min(1, t * 60) * min(1, (0.5 - t) * 20) * (t > 0.17 && t < 0.24 ? 0 : 1);
    const tone = (hz: number) =>
      [1, 2, 3, 4, 5].reduce((sum, n) => sum + sin(2 * PI * hz * n * t) / n, 0);
    return (tone(392) + tone(494)) * on;
  });
/** Wheels in a tin box, to go around and around: its end fits its beginning. */
const whirr: Made = (rate, seed) => {
  const luck = noise(seed + 21);
  const seconds = 1;
  let [a, b] = [0, 0];
  return make(rate, seconds, (t) => {
    // Whole numbers of teeth in a second, so it closes.
    const teeth = max(0, sin(2 * PI * 64 * t)) ** 6;
    a += (luck() - a) * 0.55;
    b += (a - b) * 0.12;
    return (a - b) * (0.14 + teeth) + 0.02 * sin(2 * PI * 128 * t) + 0.02 * sin(2 * PI * 384 * t);
  });
};

export const VOICES = {
  ...{ step, fall, tooth, bell, gate, marble },
  ...{ splash, slip, twang, creak, whistle, horn, whirr },
} as const satisfies Record<string, Tones | Made>;
export type Voice = keyof typeof VOICES;

/** Every toy has a pitch of its own: a barrel is lower than somebody small. The last one is the cop. */
export const PITCH: readonly number[] = [1.04, 0.92, 1.16, 0.7, 0.82, 1.34, 0.6];

/** For who has it right, and for who has not. */
export const TUNES: Record<"won" | "lost", readonly Note[]> = {
  won: [523, 659, 784, 1047, 784, 1047].map((hz, k) => ({
    hz,
    after: k * 0.11,
    seconds: k === 5 ? 0.4 : 0.14,
    loud: 0.22,
  })),
  lost: [392, 330].map((hz, k) => ({ hz, after: k * 0.18, seconds: 0.2, loud: 0.13 })),
};
