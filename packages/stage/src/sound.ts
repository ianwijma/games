/**
 * What a machine sounds like. No sound files: every hit is a few tones that die out quickly, worked out
 * once when the first sound may be heard.
 *
 * A sound that fails is a silence, never a broken game.
 */

/** Something that is hit: its own tones, and the tick of the hit itself. */
export interface Tones {
  /** Each: hertz, how loud, and in how many seconds it dies out. */
  tones: readonly (readonly [hz: number, loud: number, seconds: number])[];
  /** The tick: how loud, in how many seconds it is gone, and how dull it is (0 sharp, 1 dull). */
  tick: readonly [loud: number, seconds: number, dull: number];
}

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

/**
 * A sound that a package works out itself, for what is more than a hit, such as paper: samples from -1
 * to 1 at so many a second. Another `seed` is another one of the same kind.
 */
export type Made = (rate: number, seed: number) => Float32Array<ArrayBuffer>;

/** A hit that is worth hearing. */
export interface Heard<Name extends string = string> {
  what: Name;
  /** 0 to 1. */
  loud: number;
  x: number;
  /** 1 is as it is, 2 is twice as high. */
  pitch?: number;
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

export interface Desk<Name extends string> {
  /** From a tap or a key: a browser only lets sound begin there. Call it on every one. */
  tap(): void;
  /** Whether it may be heard. */
  on: boolean;
  /**
   * Hits of this moment. `pick` chooses them, and hears how many more fit: more than that is noise, and
   * work for nothing. It is not asked when nobody can hear it.
   */
  hits(pick: (room: number) => readonly Heard<Name>[]): void;
  notes(notes: readonly Note[]): void;
  /**
   * One tone that goes on, such as a motor: call it in every picture with how high and how loud (0 to 1) it is
   * now. It slides there, and at 0 it is silent. It falls silent by itself when the calls stop.
   */
  hum(hz: number, loud: number): void;
  /**
   * A voice that goes on, such as a ball that rolls: call it in every picture, as `hum`. It is meant for a
   * `Made` whose end fits its beginning. `Tones` die out, so in a loop they become a rattle. `pitch` is above 0,
   * and nothing higher than `brightest` (hertz) is heard.
   */
  goes(what: Name, how: { loud: number; pitch?: number; brightest?: number; x?: number }): void;
  dispose(): void;
}

/** Hits in a tenth of a second. */
const A_MOMENT = 12;
/** Other pitches of the same hit, or a pile of chips sounds like a machine gun. The first is as it was written. */
const PITCHES = [1, 0.9, 1.04, 0.95, 1.1];
/** Milliseconds between making two of them: a picture or two in between, so nobody sees it. */
const ONE_BY_ONE = 40;
/** So many seconds after the last call a sound that goes on falls silent. Longer than the slowest picture takes. */
const LEFT_ALONE = 0.4;

/**
 * How loud a sound that goes on is from `now` on. It plans the silence too, and the next call takes that plan back: a tab
 * that nobody sees draws no pictures, so nobody would come to stop it.
 */
function keepGoing(gain: AudioParam, loud: number, now: number) {
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(Math.max(0, loud), now, 0.04);
  gain.setTargetAtTime(0, now + LEFT_ALONE, 0.1);
}

/** What a voice that goes on is made of. */
interface Going {
  source: AudioBufferSourceNode;
  soft: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
}

export function createDesk<Name extends string>(options: {
  voices: Readonly<Record<Name, Tones | Made>>;
  volume?: number;
  /** How far aside something is that you hear on that side, in centimetres. */
  wide?: number;
  makeContext?: () => AudioContext;
}): Desk<Name> {
  const { voices, volume = 0.7, wide = 24, makeContext = () => new AudioContext() } = options;
  /** `made`: of every voice one at first, and the other pitches when it has been hit. */
  let desk: { ctx: AudioContext; out: AudioNode; made: Record<Name, AudioBuffer[]> } | null = null;
  /** What has been hit, so its other pitches are made or on their way. */
  const varied = new Set<Name>();
  let on = true;
  let dead = false;
  let turn = 0;
  /** When the hits of the last moment were, in seconds of the context. */
  let recent: number[] = [];
  /** The tone that goes on. It is only made when somebody asks for it. */
  let motor: { tones: OscillatorNode[]; gain: GainNode } | null = null;
  /** The voices that go on, by their name. */
  const going = new Map<Name, Going>();
  /** On which side something is heard. */
  const aside = (x: number) => Math.max(-0.7, Math.min(0.7, x / wide));

  const attempt = <T>(run: () => T): T | undefined => {
    try {
      const result = run();
      if (result instanceof Promise) result.catch(() => {});
      return result;
    } catch {
      return undefined;
    }
  };
  const bake = (ctx: AudioContext, voice: Tones | Made, i: number) => {
    const samples =
      typeof voice === "function"
        ? voice(ctx.sampleRate, i + 1)
        : ring(voice, ctx.sampleRate, PITCHES[i], i + 1);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    return buffer;
  };
  /** Makes the other pitches of a voice. At the first tap they would hold up the page: half a second where it is slow. */
  const vary = (what: Name) => {
    setTimeout(() => {
      const all = desk?.made[what];
      if (!desk || !all) return;
      const { ctx } = desk;
      const next = attempt(() => bake(ctx, voices[what], all.length));
      if (!next) return;
      all.push(next);
      if (all.length < PITCHES.length) vary(what);
    }, ONE_BY_ONE);
  };
  const open = () => {
    const ctx = makeContext();
    const out = ctx.createGain();
    out.gain.value = volume;
    // Many chips at once are loud: this keeps them from crackling.
    const press = ctx.createDynamicsCompressor();
    out.connect(press).connect(ctx.destination);
    const made = Object.fromEntries(
      Object.entries<Tones | Made>(voices).map(([name, voice]) => [name, [bake(ctx, voice, 0)]]),
    ) as Record<Name, AudioBuffer[]>;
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
    hits(pick) {
      const now = playing();
      if (!now) return;
      const { ctx, out, made } = now;
      recent = recent.filter((t) => t > ctx.currentTime - 0.1);
      for (const { what, loud, x, pitch } of pick(A_MOMENT - recent.length)) {
        attempt(() => {
          const source = ctx.createBufferSource();
          const all = made[what];
          source.buffer = all[turn++ % all.length] as AudioBuffer;
          if (!varied.has(what)) {
            varied.add(what);
            vary(what);
          }
          if (pitch !== undefined) source.playbackRate.value = pitch;
          const gain = ctx.createGain();
          gain.gain.value = loud;
          const pan = ctx.createStereoPanner();
          pan.pan.value = aside(x);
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
    hum(hz, loud) {
      const now = playing();
      if (!now || (!motor && loud <= 0)) return;
      const { ctx, out } = now;
      attempt(() => {
        if (!motor) {
          const gain = ctx.createGain();
          gain.gain.value = 0;
          // Round tones only, and the sharp part of them cut off: a motor behind wood, not a buzz.
          const soft = ctx.createBiquadFilter();
          soft.type = "lowpass";
          soft.frequency.value = 520;
          const tones = [1, 2.01, 3.02].map((times, i) => {
            const tone = ctx.createOscillator();
            tone.type = "triangle";
            tone.frequency.value = hz * times;
            const own = ctx.createGain();
            own.gain.value = [1, 0.45, 0.2][i] as number;
            tone.connect(own).connect(soft);
            tone.start();
            return tone;
          });
          soft.connect(gain).connect(out);
          motor = { tones, gain };
        }
        for (const [i, tone] of motor.tones.entries()) {
          tone.frequency.setTargetAtTime(
            hz * ([1, 2.01, 3.02][i] as number),
            ctx.currentTime,
            0.05,
          );
        }
        keepGoing(motor.gain.gain, loud, ctx.currentTime);
      });
    },
    goes(what, { loud, pitch = 1, brightest = 20000, x = 0 }) {
      const now = playing();
      if (!now || (!going.has(what) && loud <= 0)) return;
      const { ctx, out, made } = now;
      const highest = Math.min(brightest, ctx.sampleRate / 2.1);
      attempt(() => {
        let own = going.get(what);
        if (!own) {
          // It begins as it should be now. Only from then on it slides.
          const source = ctx.createBufferSource();
          // Always the same one of them, or it would jump to another.
          source.buffer = made[what][0] as AudioBuffer;
          source.loop = true;
          source.playbackRate.value = pitch;
          const soft = ctx.createBiquadFilter();
          soft.type = "lowpass";
          soft.frequency.value = highest;
          const gain = ctx.createGain();
          gain.gain.value = 0;
          const pan = ctx.createStereoPanner();
          pan.pan.value = aside(x);
          source.connect(soft).connect(gain).connect(pan).connect(out);
          source.start();
          own = { source, soft, gain, pan };
          going.set(what, own);
        }
        const at = ctx.currentTime;
        own.source.playbackRate.setTargetAtTime(pitch, at, 0.05);
        own.soft.frequency.setTargetAtTime(highest, at, 0.05);
        own.pan.pan.setTargetAtTime(aside(x), at, 0.03);
        keepGoing(own.gain.gain, loud, at);
      });
    },
    dispose() {
      dead = true;
      motor = null;
      going.clear();
      const ctx = desk?.ctx;
      desk = null;
      if (ctx) attempt(() => ctx.close());
    },
  };
}
