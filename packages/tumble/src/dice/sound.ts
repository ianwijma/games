/**
 * What dice sound like. After somebody who matched one to a real die: a clack between 2 and 5 kilohertz, a thump of
 * the board around 165 hertz, and 20 decibel softer after 22 milliseconds. Pure tones "sounded like tin", so a clack
 * is a cloud of many tones. No sound files. Pure.
 */
import type { Heard, Made } from "@games/stage";
import type { Against, Hit } from "./throw";

/** So many tones between two pitches, how loud together, and in how many seconds they die out. */
interface Cloud {
  from: number;
  to: number;
  many: number;
  loud: number;
  seconds: number;
}
const SOUNDS: Record<Against, { seconds: number; clouds: readonly Cloud[] }> = {
  /** Cloth over a board: more thump than clack. */
  cloth: {
    seconds: 0.12,
    clouds: [
      { from: 120, to: 230, many: 8, loud: 0.95, seconds: 0.021 },
      { from: 480, to: 1100, many: 12, loud: 0.3, seconds: 0.009 },
      { from: 1700, to: 3600, many: 30, loud: 0.24, seconds: 0.006 },
    ],
  },
  /** The rubber of the edge: dull, and lower. */
  wall: {
    seconds: 0.18,
    clouds: [
      { from: 90, to: 170, many: 8, loud: 1, seconds: 0.034 },
      { from: 300, to: 760, many: 14, loud: 0.42, seconds: 0.013 },
      { from: 1500, to: 2600, many: 20, loud: 0.1, seconds: 0.005 },
    ],
  },
  /** Die on die: the clack itself. */
  die: {
    seconds: 0.07,
    clouds: [
      { from: 1900, to: 2700, many: 26, loud: 0.8, seconds: 0.0095 },
      { from: 3000, to: 5200, many: 34, loud: 0.6, seconds: 0.006 },
      { from: 700, to: 1100, many: 8, loud: 0.22, seconds: 0.007 },
    ],
  },
};

function made(what: Against): Made {
  const { seconds, clouds } = SOUNDS[what];
  return (rate, seed) => {
    const out = new Float32Array(Math.ceil(seconds * rate));
    let state = Math.imul(seed, 2654435761) >>> 0 || 1;
    const luck = () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 2 ** 32;
    };
    for (const { from, to, many, loud, seconds: dies } of clouds) {
      for (let k = 0; k < many; k++) {
        const step = (from * (to / from) ** luck() * Math.PI * 2) / rate;
        const begin = luck() * Math.PI * 2;
        const own = (loud * (0.5 + luck())) / Math.sqrt(many);
        const fade = dies * (0.7 + luck() * 0.6) * rate;
        for (let i = 0; i < out.length; i++) {
          out[i] = (out[i] as number) + own * Math.sin(begin + step * i) * Math.exp(-i / fade);
        }
      }
    }
    // It begins within half a millisecond, and not with a jump.
    const soft = Math.round(rate * 0.0005);
    const top = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0.001);
    return out.map((v, i) => (v / top) * 0.9 * Math.min(1, i / soft));
  };
}
/** The voices of dice, for a `createDesk`. */
export const DICE_VOICES: Readonly<Record<Against, Made>> = {
  cloth: made("cloth"),
  wall: made("wall"),
  die: made("die"),
};

/** What there is to hear of these hits, the loudest first. Harder is louder, and a bit higher. */
export const heardOf = (hits: readonly Hit[]): Heard<Against>[] =>
  [...hits]
    .sort((a, b) => b.hard - a.hard)
    .map(({ against, hard, x }) => {
      const part = Math.min(1, hard / 260);
      const loud = 0.05 + part ** 0.8 * (against === "die" ? 0.8 : 1);
      return { what: against, loud: Math.min(1, loud), x, pitch: 0.92 + part * 0.16 };
    });
