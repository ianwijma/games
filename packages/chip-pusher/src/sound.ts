/**
 * What a table sounds like. No sound files: every hit is a few tones that die out quickly, worked out
 * once when the first sound may be heard.
 *
 * A sound that fails is a silence, never a broken game.
 */
import type { Knock } from "./engine";

/** Something that is hit: its own tones, and the tick of the hit itself. */
export interface Tones {
  /** Each: hertz, how loud, and in how many seconds it dies out. */
  tones: readonly (readonly [hz: number, loud: number, seconds: number])[];
  /** The tick: how loud, in how many seconds it is gone, and how dull it is (0 sharp, 1 dull). */
  tick: readonly [loud: number, seconds: number, dull: number];
}

/** How the pieces of a game sound when they hit each other, a floor of the machine, a wall or a pin. */
export interface Voice {
  piece: Tones;
  floor: Tones;
  wall: Tones;
  card: Tones;
  pin: Tones;
}

const FELT: Tones = {
  tones: [
    [190, 0.5, 0.03],
    [410, 0.25, 0.018],
  ],
  tick: [0.4, 0.012, 0.85],
};
const WOOD: Tones = {
  tones: [
    [620, 0.4, 0.028],
    [1370, 0.3, 0.018],
    [2300, 0.12, 0.012],
  ],
  tick: [0.3, 0.006, 0.5],
};
const CARD: Tones = { tones: [[260, 0.12, 0.02]], tick: [0.6, 0.035, 0.45] };
/** Thin steel in a wooden board: a small, clear tink. */
const PIN: Tones = {
  tones: [
    [2870, 0.4, 0.05],
    [4690, 0.24, 0.03],
    [7350, 0.12, 0.016],
    [540, 0.16, 0.02],
  ],
  tick: [0.2, 0.002, 0.3],
};

/** Casino chips: a dry click. */
export const CLAY: Voice = {
  piece: {
    tones: [
      [2350, 0.42, 0.016],
      [3820, 0.36, 0.011],
      [5900, 0.24, 0.007],
      [8700, 0.1, 0.004],
    ],
    tick: [0.3, 0.003, 0.15],
  },
  floor: FELT,
  wall: WOOD,
  card: CARD,
  pin: PIN,
};

/** Metal coins: they ring. */
export const COINS: Voice = {
  piece: {
    tones: [
      [4150, 0.3, 0.09],
      [6730, 0.26, 0.12],
      [9480, 0.18, 0.08],
      [12600, 0.08, 0.05],
    ],
    tick: [0.35, 0.002, 0.05],
  },
  floor: { tones: [[2900, 0.12, 0.03], ...FELT.tones], tick: [0.3, 0.006, 0.5] },
  wall: { tones: [[3300, 0.16, 0.04], ...WOOD.tones], tick: [0.3, 0.004, 0.3] },
  card: CARD,
  pin: PIN,
};

/** A hit as samples, from -1 to 1. `pitch` 1 is as written. The same `seed` gives the same tick. */
export function ring(voice: Tones, rate: number, pitch = 1, seed = 1): Float32Array<ArrayBuffer> {
  const longest = Math.max(voice.tick[1], ...voice.tones.map(([, , s]) => s));
  // Seven times the time to die out is a thousandth: silence.
  const out = new Float32Array(Math.ceil(longest * 7 * rate));
  for (const [hz, loud, seconds] of voice.tones) {
    const step = (hz * pitch * Math.PI * 2) / rate;
    // Higher than this the samples cannot follow.
    if (step >= Math.PI) continue;
    for (let i = 0; i < out.length; i++) {
      out[i] = (out[i] as number) + loud * Math.sin(step * i) * Math.exp(-i / (seconds * rate));
    }
  }
  const [loud, seconds, dull] = voice.tick;
  let state = seed >>> 0 || 1;
  let soft = 0;
  for (let i = 0; i < out.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const noise = (state >>> 0) / 2 ** 31 - 1;
    soft += (noise - soft) * (1 - dull * 0.95);
    out[i] = (out[i] as number) + loud * soft * Math.exp(-i / (seconds * rate));
  }
  const top = out.reduce((a, b) => Math.max(a, Math.abs(b)), 0.001);
  for (let i = 0; i < out.length; i++) out[i] = ((out[i] as number) / top) * 0.9;
  return out;
}

export type Struck = keyof Voice;

/** A hit that is worth hearing. */
export interface Heard {
  what: Struck;
  /** 0 to 1. */
  loud: number;
  x: number;
}

/** Hits in one step, and in a tenth of a second. More than that is noise, and work for nothing. */
const A_STEP = 3;
const A_MOMENT = 12;

/** Out of all hits: the few that an ear would pick out. `room`: how many more fit in this moment. */
export function pickHits(knocks: readonly Knock[], room: number): Heard[] {
  return knocks
    .map(({ speed, what, on, x }): Heard => {
      const struck: Struck =
        what === "card" || on === "card" ? "card" : on === "chip" ? "piece" : on;
      // A chip out of the slot comes down at about 130 cm/s.
      const loud = Math.min(1, Math.max(0, (speed - 10) / 130)) ** 1.3;
      return { what: struck, loud: loud * (struck === "piece" ? 1 : 0.8), x };
    })
    .filter((hit) => hit.loud > 0.015)
    .sort((a, b) => b.loud - a.loud)
    .slice(0, Math.max(0, Math.min(A_STEP, room)));
}

/** A tone of the game itself, such as for a win. */
export interface Note {
  hz: number;
  /** Seconds from now. */
  after?: number;
  /** Seconds in which it dies out. Default 0.25. */
  seconds?: number;
  /** 0 to 1. Default 0.3. */
  loud?: number;
}

export interface Sound {
  /** From a tap or a key: a browser only lets sound begin there. Call it on every one. */
  tap(): void;
  /** Whether it may be heard. */
  on: boolean;
  /** After every step of the table. */
  hits(knocks: readonly Knock[]): void;
  notes(notes: readonly Note[]): void;
  dispose(): void;
}

/** Other pitches of the same hit, or a pile of chips sounds like a machine gun. */
const PITCHES = [0.9, 0.95, 1, 1.04, 1.1];

export function createSound(
  options: { voice?: Voice; volume?: number; makeContext?: () => AudioContext } = {},
): Sound {
  const { voice = CLAY, volume = 0.7, makeContext = () => new AudioContext() } = options;
  let desk: { ctx: AudioContext; out: AudioNode; made: Record<Struck, AudioBuffer[]> } | null =
    null;
  let on = true;
  let dead = false;
  let turn = 0;
  /** When the hits of the last moment were, in seconds of the context. */
  let recent: number[] = [];

  const attempt = <T>(run: () => T): T | undefined => {
    try {
      const result = run();
      if (result instanceof Promise) result.catch(() => {});
      return result;
    } catch {
      return undefined;
    }
  };
  const open = () => {
    const ctx = makeContext();
    const out = ctx.createGain();
    out.gain.value = volume;
    // Many chips at once are loud: this keeps them from crackling.
    const press = ctx.createDynamicsCompressor();
    out.connect(press).connect(ctx.destination);
    const bake = (tones: Tones) =>
      PITCHES.map((pitch, i) => {
        const samples = ring(tones, ctx.sampleRate, pitch, i + 1);
        const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buffer.copyToChannel(samples, 0);
        return buffer;
      });
    const made = {
      piece: bake(voice.piece),
      floor: bake(voice.floor),
      wall: bake(voice.wall),
      card: bake(voice.card),
      pin: bake(voice.pin),
    };
    return { ctx, out, made };
  };
  /** Only while its clock runs. Started on a clock that stands still, all of it comes at once later. */
  const playing = () => (on && desk?.ctx.state === "running" ? desk : null);

  return {
    tap() {
      if (dead || !on) return;
      desk ??= attempt(open) ?? null;
      const ctx = desk?.ctx;
      if (ctx && ctx.state !== "running") attempt(() => ctx.resume());
    },
    get on() {
      return on;
    },
    set on(next) {
      on = next;
      const ctx = desk?.ctx;
      if (ctx) attempt(() => (next ? ctx.resume() : ctx.suspend()));
    },
    hits(knocks) {
      const now = playing();
      if (!now || knocks.length === 0) return;
      const { ctx, out, made } = now;
      recent = recent.filter((t) => t > ctx.currentTime - 0.1);
      for (const { what, loud, x } of pickHits(knocks, A_MOMENT - recent.length)) {
        attempt(() => {
          const source = ctx.createBufferSource();
          source.buffer = made[what][turn++ % PITCHES.length] as AudioBuffer;
          const gain = ctx.createGain();
          gain.gain.value = loud;
          const pan = ctx.createStereoPanner();
          pan.pan.value = Math.max(-0.7, Math.min(0.7, x / 24));
          source.connect(gain).connect(pan).connect(out);
          source.start();
          recent.push(ctx.currentTime);
        });
      }
    },
    notes(notes) {
      const now = playing();
      if (!now) return;
      const { ctx, out } = now;
      for (const { hz, after = 0, seconds = 0.25, loud = 0.3 } of notes) {
        attempt(() => {
          const at = ctx.currentTime + after;
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(loud, at + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds * 4);
          gain.connect(out);
          // A tone and a softer one far above it: a little bell.
          for (const [times, part] of [
            [1, 1],
            [2.76, 0.22],
          ] as const) {
            const tone = ctx.createOscillator();
            tone.frequency.value = hz * times;
            const own = ctx.createGain();
            own.gain.value = part;
            tone.connect(own).connect(gain);
            tone.start(at);
            tone.stop(at + seconds * 4);
          }
        });
      }
    },
    dispose() {
      dead = true;
      const ctx = desk?.ctx;
      desk = null;
      if (ctx) attempt(() => ctx.close());
    },
  };
}
