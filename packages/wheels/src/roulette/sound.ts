/**
 * What a ball in a wheel sounds like. No sound files: worked out as samples, after what was measured in a
 * recording of a real spin. Rolling is noise from the wood, and every hit is heard as hard as it was. Pure.
 */
import type { Made, Tones } from "@games/stage";
import type { Knock } from "./ball";
import type { Stuff } from "./bowl";

/** What it is made of rings at its own heights, and all of it is gone in some hundredths of a second. */
export const KNOCKS: Record<Stuff, Tones> = {
  /** Down on the slope: dull. */
  wood: {
    tones: [
      [290, 0.9, 0.016],
      [470, 0.6, 0.011],
      [1080, 0.4, 0.006],
    ],
    tick: [0.35, 0.003, 0.6],
  },
  /** On the numbers. */
  ring: {
    tones: [
      [450, 0.4, 0.011],
      [1010, 0.7, 0.008],
      [1260, 0.6, 0.007],
      [2300, 0.4, 0.005],
    ],
    tick: [0.4, 0.002, 0.3],
  },
  /** The bottom of a pocket: a tock. */
  pocket: {
    tones: [
      [690, 1, 0.009],
      [1090, 0.4, 0.007],
      [2650, 0.3, 0.004],
      [3300, 0.25, 0.004],
    ],
    tick: [0.4, 0.002, 0.3],
  },
  /** The wall between two pockets: the bright tick that you wait for. */
  fret: {
    tones: [
      [690, 0.4, 0.008],
      [1140, 0.5, 0.008],
      [2150, 0.5, 0.007],
      [3240, 0.95, 0.007],
      [4350, 0.5, 0.005],
      [5700, 0.4, 0.004],
    ],
    tick: [0.7, 0.0018, 0.05],
  },
  /** A pin of brass: it rings on a little. */
  pin: {
    tones: [
      [980, 0.35, 0.01],
      [2150, 0.6, 0.02],
      [3310, 0.9, 0.028],
      [5120, 0.5, 0.02],
      [7350, 0.22, 0.012],
    ],
    tick: [0.5, 0.0015, 0.05],
  },
};

/** How loud each is beside the others when it is hit as hard. */
const LEVEL: Record<Stuff, number> = { wood: 0.55, ring: 0.6, pocket: 0.75, fret: 1, pin: 0.9 };
/** So hard (cm a second) is as loud as it gets. */
const HARD = 95;
/** How loud a hit is, from 0 to 1. A soft one is still heard. */
export const loudOf = ({ what, hard }: Knock): number =>
  LEVEL[what] * Math.min(1, (hard / HARD) ** 0.8);

/** The wood of the bowl sings along at these heights, whatever the speed of the ball: hertz, how much, how narrow. */
const SINGS = [
  [450, 1.1, 5],
  [1000, 0.9, 7],
  [1250, 1, 7],
  [2150, 0.55, 8],
  [3300, 0.16, 8],
] as const;
/** Seconds of rolling. The end of it goes over into its beginning. */
const LASTS = 2.4;

/** A ball that rolls on wood, to play around and around. */
export const rolling: Made = (rate, seed) => {
  const length = Math.round(LASTS * rate);
  const over = Math.round(0.25 * rate);
  const raw = new Float32Array(length + over);
  let state = (seed * 2654435761) >>> 0 || 1;
  const luck = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 31 - 1;
  };
  const filters = SINGS.map(([hz, much, narrow]) => {
    const w = (2 * Math.PI * hz) / rate;
    const wide = Math.sin(w) / (2 * narrow);
    return {
      much: (much * wide) / (1 + wide),
      a1: (-2 * Math.cos(w)) / (1 + wide),
      a2: (1 - wide) / (1 + wide),
      ...{ x1: 0, x2: 0, y1: 0, y2: 0 },
    };
  });
  // Everything under this height is as loud as the rest, and above it there is less and less.
  const soft = 1 - Math.exp((-2 * Math.PI * 2100) / rate);
  let [low, lower] = [0, 0];
  let grain = 1;
  for (let i = 0; i < raw.length; i++) {
    const x = luck();
    low += (x - low) * soft;
    lower += (low - lower) * soft;
    let out = lower * 0.42;
    for (const f of filters) {
      const y = f.much * (x - f.x2) - f.a1 * f.y1 - f.a2 * f.y2;
      // One by one, and not as lists: this runs 640,000 times at the first tap on a phone.
      f.x2 = f.x1;
      f.x1 = x;
      f.y2 = f.y1;
      f.y1 = y;
      out += y * 2.2;
    }
    // Wood is not even: it purrs a little.
    if (i % 380 === 0) grain += (0.75 + (luck() + 1) * 0.25 - grain) * 0.6;
    raw[i] = out * grain;
  }
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const part = i / over;
    const now = raw[i] as number;
    // The first quarter of a second comes in while what would come after the end goes out.
    out[i] =
      part < 1 ? now * Math.sqrt(part) + (raw[length + i] as number) * Math.sqrt(1 - part) : now;
  }
  const top = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0.001);
  for (let i = 0; i < length; i++) out[i] = ((out[i] as number) / top) * 0.9;
  return out;
};

/** How the rolling sounds at this speed on the rim (radians a second): softer and duller when it slows down. */
export function rollingAt(speed: number): { loud: number; pitch: number; brightest: number } {
  const part = Math.max(0, Math.min(1, (speed - 2.6) / 6.5));
  return {
    loud: speed <= 0 ? 0 : 0.045 + 0.24 * part ** 1.5,
    pitch: 0.94 + 0.1 * part,
    // Nothing above this height gets through, in hertz.
    brightest: 1700 + 3800 * part,
  };
}
