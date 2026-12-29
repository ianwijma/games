/**
 * What cards and chips sound like. No sound files: every sound is worked out once, as samples. Mostly
 * tones that die out quickly, and as little noise as a card can do with. Pure.
 */
import type { Noise } from "./motion/move";

/** Each: hertz, how loud, and in how many seconds it dies out. A fourth one is where the tone goes. */
type Tone = readonly [hz: number, loud: number, seconds: number, to?: number];
/** Air or paper: noise around this many hertz, that swells and dies out. */
interface Breath {
  hz: number;
  loud: number;
  swells: number;
  seconds: number;
}
interface Voice {
  tones: readonly Tone[];
  breath?: Breath;
}

const VOICES: Record<Noise, Voice> = {
  /** Paper along the mouth of the shoe. */
  pull: {
    tones: [[340, 0.1, 0.03]],
    breath: { hz: 1500, loud: 0.5, swells: 0.03, seconds: 0.028 },
  },
  /** A card slaps down on cloth: a soft knock with a bit of paper in it. */
  land: {
    tones: [
      [172, 0.8, 0.03, 105],
      [410, 0.36, 0.014],
      [980, 0.16, 0.006],
    ],
    breath: { hz: 1900, loud: 0.34, swells: 0.001, seconds: 0.011 },
  },
  /** It bends and lets go. */
  turn: {
    tones: [[620, 0.16, 0.01, 880]],
    breath: { hz: 2100, loud: 0.4, swells: 0.05, seconds: 0.03 },
  },
  /** Clay on clay: a dry click. */
  chip: {
    tones: [
      [2350, 0.42, 0.016],
      [3820, 0.34, 0.011],
      [5900, 0.2, 0.007],
      [1180, 0.2, 0.012],
    ],
  },
  /** Clay on cloth. */
  felt: {
    tones: [
      [205, 0.6, 0.026, 150],
      [1240, 0.26, 0.012],
      [2480, 0.16, 0.008],
    ],
  },
  /** A stack over the cloth. */
  slide: { tones: [[150, 0.2, 0.09]], breath: { hz: 700, loud: 0.6, swells: 0.09, seconds: 0.07 } },
  /** Cards are gathered. */
  sweep: {
    tones: [[260, 0.1, 0.02]],
    breath: { hz: 1200, loud: 0.4, swells: 0.035, seconds: 0.03 },
  },
  /** Brass on cloth: a soft thump, and it rings a little because the cloth holds it. */
  cup: {
    tones: [
      [165, 0.7, 0.03, 118],
      [1130, 0.2, 0.05],
      [2790, 0.13, 0.034],
      [4310, 0.06, 0.02],
    ],
  },
  /** Let go of the cloth: now it can ring. */
  lift: {
    tones: [
      [1130, 0.34, 0.13],
      [2790, 0.26, 0.1],
      [4310, 0.12, 0.06],
    ],
    breath: { hz: 1500, loud: 0.1, swells: 0.02, seconds: 0.02 },
  },
};

/** As samples from -1 to 1, a bit different for every `seed`. The loudest one is at 0.9. */
export function soundOf(what: Noise, rate: number, seed = 1): Float32Array<ArrayBuffer> {
  const { tones, breath } = VOICES[what];
  const longest = Math.max(
    ...tones.map(([, , seconds]) => seconds * 7),
    breath ? breath.swells * 2 + breath.seconds * 7 : 0,
  );
  const out = new Float32Array(Math.ceil(longest * rate));
  const add = (i: number, v: number) => {
    out[i] = (out[i] as number) + v;
  };
  let state = (seed * 2654435761) >>> 0 || 1;
  const luck = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 31 - 1;
  };
  const own = 1 + luck() * 0.04;
  for (const [hz, loud, seconds, to = hz] of tones) {
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const gone = Math.exp(-i / (seconds * rate));
      add(i, loud * gone * Math.sin(turn));
      turn += ((to + (hz - to) * gone) * own * Math.PI * 2) / rate;
    }
  }
  if (breath) {
    // A filter that lets one height through: the noise becomes air, and does not crackle.
    const w = (2 * Math.PI * breath.hz * own) / rate;
    const wide = Math.sin(w) / 1.6;
    const [a1, a2] = [(-2 * Math.cos(w)) / (1 + wide), (1 - wide) / (1 + wide)];
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < out.length; i++) {
      const x = luck();
      const y = (wide / (1 + wide)) * (x - x2) - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      const t = i / rate;
      const swell =
        t < breath.swells
          ? Math.sin((Math.PI / 2) * (t / breath.swells)) ** 2
          : Math.exp(-(t - breath.swells) / breath.seconds);
      add(i, breath.loud * swell * y * 2);
    }
  }
  const top = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0.001);
  for (let i = 0; i < out.length; i++) out[i] = ((out[i] as number) / top) * 0.9;
  // It ends in silence, and not with a tick.
  const fade = Math.min(out.length, Math.round(rate * 0.004));
  for (let i = 0; i < fade; i++) {
    const k = out.length - 1 - i;
    out[k] = ((out[k] as number) * i) / fade;
  }
  return out;
}

/** Little bells: hertz, and seconds from the start. */
export type Tune = readonly (readonly [hz: number, after: number])[];
const [C, E, G, A, HIGH_C, HIGH_E] = [523.3, 659.3, 784, 880, 1046.5, 1318.5] as const;
export const TUNES = {
  won: [
    [E, 0],
    [A, 0.09],
  ],
  natural: [
    [C, 0],
    [E, 0.08],
    [G, 0.16],
    [HIGH_C, 0.24],
    [HIGH_E, 0.36],
  ],
  /** The dealer went over 21, and all of you win. */
  together: [
    [C, 0],
    [G, 0.1],
    [HIGH_C, 0.2],
  ],
  draw: [[E, 0]],
} as const satisfies Record<string, Tune>;
