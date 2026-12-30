/**
 * What dice under a dome sound like. Every hit of the engine is one sound, and harder is louder. A closed dome lets the low
 * part through and keeps the sharp part in. No number is ever in a sound. No sound files. Pure.
 */
import type { Heard, Made } from "@games/stage";
import type { Rattle } from "./shaker";
import type { Bump } from "./show";

/** Dull glass, in which you see something move, or a lid of metal: then you only hear it. */
export const DOMES = ["glass", "metal"] as const;
export type Dome = (typeof DOMES)[number];

/** So many tones between two pitches, how loud together, and in how many seconds they die out. */
type Cloud = readonly [from: number, to: number, many: number, loud: number, seconds: number];
const made =
  (seconds: number, ...clouds: readonly Cloud[]): Made =>
  (rate, seed) => {
    const out = new Float32Array(Math.ceil(seconds * rate));
    let state = Math.imul(seed, 2654435761) >>> 0 || 1;
    const luck = () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 2 ** 32;
    };
    for (const [from, to, many, loud, dies] of clouds) {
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

/** The voices of a dome, for a `createDesk`. */
export const DOME_VOICES = {
  /** Die on die, heard through the dome. */
  domeDie: made(
    0.08,
    [1300, 2300, 26, 0.8, 0.01],
    [2600, 3900, 22, 0.35, 0.006],
    [500, 900, 8, 0.3, 0.009],
  ),
  /** On the cloth in the dish. */
  domeFloor: made(
    0.11,
    [150, 300, 8, 0.9, 0.02],
    [500, 1200, 14, 0.42, 0.01],
    [1600, 2800, 18, 0.2, 0.006],
  ),
  /** Thick glass that somebody holds: a short ring. */
  domeGlass: made(
    0.3,
    [1500, 3100, 9, 0.65, 0.034],
    [3800, 6200, 12, 0.3, 0.013],
    [420, 800, 7, 0.35, 0.014],
  ),
  /** A metal lid: lower, and it rings longer. */
  domeMetal: made(
    0.5,
    [640, 1300, 7, 0.6, 0.07],
    [1900, 3600, 12, 0.42, 0.042],
    [250, 420, 5, 0.3, 0.03],
  ),
  /** The dish comes down on the table. */
  domeDown: made(
    0.3,
    [70, 150, 9, 1, 0.045],
    [280, 700, 12, 0.45, 0.018],
    [1400, 2600, 12, 0.16, 0.02],
  ),
} as const satisfies Readonly<Record<string, Made>>;
export type DomeVoice = keyof typeof DOME_VOICES;

const wallOf = (dome: Dome): DomeVoice => (dome === "glass" ? "domeGlass" : "domeMetal");
/** At most so many hits in one picture: more is only noise. */
const MOST = 5;
/** What there is to hear of these hits, the loudest first. */
export const rattleOf = (rattles: readonly Rattle[], dome: Dome): Heard<DomeVoice>[] =>
  [...rattles]
    .sort((a, b) => b.hard - a.hard)
    .slice(0, MOST)
    .map(({ against, hard, x }) => {
      const part = Math.min(1, hard / 300);
      const own = { die: 0.75, floor: 0.9, dome: 0.6 }[against];
      const what = against === "dome" ? wallOf(dome) : against === "die" ? "domeDie" : "domeFloor";
      return { what, loud: Math.min(1, (0.03 + part ** 0.85) * own), x, pitch: 0.93 + part * 0.14 };
    });
export const bumpOf = ({ what, loud }: Bump, dome: Dome): Heard<DomeVoice> => {
  if (what === "down") return { what: "domeDown", loud: loud * 0.72, x: 0 };
  if (what === "slide") return { what: "domeFloor", loud, x: 0, pitch: 0.9 };
  return { what: wallOf(dome), loud: loud * 0.6, x: 0, pitch: 1.12 };
};
