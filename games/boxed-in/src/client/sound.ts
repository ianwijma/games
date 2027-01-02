/**
 * Synthesised sound (plan C6, synth part): shots per weapon, steps, hits, pick-ups and knock-outs,
 * all made with WebAudio from noise and oscillators. No audio files.
 *
 * Nothing is created or played before `enable()`, which must be called from a user gesture.
 * `setEnabled(false)` silences. Volume falls with distance from the viewer, panned by direction.
 *
 * A sound whose source the viewer cannot see also yields a "ring" for the renderer. Rings come
 * from `handle()` whether or not sound is on.
 */
import { heardRing } from "../art/motion";
import type { Viewer } from "./fov";
import type { FxEvent, FxKind, Ring } from "./types";

/** How far each kind of sound carries, in token widths, and how strong its ring is. */
const REACH: Record<FxKind, number> = {
  shot: 38,
  swing: 14,
  hit: 16,
  ko: 24,
  pickup: 10,
  hop: 14,
  step: 12,
  lid: 0,
  reload: 12,
  heal: 10,
};
/** Kinds that leave a ring when the source is unseen. */
const RINGS: Partial<Record<FxKind, number>> = { shot: 1, swing: 0.45, hit: 0.5, ko: 0.8 };
/** Ring strength by gun kind (louder guns make bigger rings). */
const GUN_STRENGTH: readonly number[] = [0.7, 0.6, 1, 0.8, 1];

const MAX_VOICES = 14;
const STEP_GAP_MS = 70;

interface Tone {
  type: OscillatorType;
  f0: number;
  f1: number;
  dur: number;
  vol: number;
  /** Seconds after the start. */
  delay?: number;
}

interface Voice {
  /** Noise burst: filter type, start/end frequency (Hz), seconds. */
  noise?: { type: BiquadFilterType; f0: number; f1: number; dur: number; vol: number };
  /** Oscillator sweep. */
  tone?: Tone;
  /** Extra delayed blip (pick-up chime). */
  tone2?: Tone;
  /** Overall level before distance. */
  gain: number;
}

const SHOT_VOICES: readonly Voice[] = [
  {
    gain: 0.5,
    noise: { type: "lowpass", f0: 3200, f1: 1200, dur: 0.09, vol: 0.8 },
    tone: { type: "square", f0: 520, f1: 150, dur: 0.08, vol: 0.4 },
  },
  {
    gain: 0.36,
    noise: { type: "bandpass", f0: 2600, f1: 1800, dur: 0.05, vol: 0.9 },
    tone: { type: "sawtooth", f0: 720, f1: 300, dur: 0.04, vol: 0.3 },
  },
  {
    gain: 0.8,
    noise: { type: "lowpass", f0: 2200, f1: 500, dur: 0.24, vol: 1 },
    tone: { type: "sawtooth", f0: 190, f1: 55, dur: 0.2, vol: 0.5 },
  },
  {
    gain: 0.45,
    noise: { type: "bandpass", f0: 4200, f1: 2400, dur: 0.07, vol: 0.8 },
    tone: { type: "triangle", f0: 900, f1: 280, dur: 0.07, vol: 0.4 },
  },
  {
    gain: 1,
    noise: { type: "lowpass", f0: 1100, f1: 250, dur: 0.5, vol: 1 },
    tone: { type: "sine", f0: 150, f1: 38, dur: 0.42, vol: 0.9 },
  },
];

const OTHER_VOICES: Record<Exclude<FxKind, "shot" | "lid">, Voice> = {
  swing: { gain: 0.4, noise: { type: "bandpass", f0: 500, f1: 1800, dur: 0.16, vol: 0.9 } },
  hit: {
    gain: 0.55,
    noise: { type: "lowpass", f0: 1500, f1: 600, dur: 0.06, vol: 0.6 },
    tone: { type: "square", f0: 240, f1: 100, dur: 0.1, vol: 0.5 },
  },
  ko: { gain: 0.7, tone: { type: "sine", f0: 320, f1: 55, dur: 0.55, vol: 1 } },
  pickup: {
    gain: 0.35,
    tone: { type: "sine", f0: 660, f1: 700, dur: 0.07, vol: 1 },
    tone2: { type: "sine", f0: 990, f1: 1040, dur: 0.09, vol: 1, delay: 0.06 },
  },
  hop: { gain: 0.4, noise: { type: "lowpass", f0: 900, f1: 300, dur: 0.14, vol: 1 } },
  step: { gain: 0.16, noise: { type: "lowpass", f0: 520, f1: 260, dur: 0.045, vol: 1 } },
  // Magazine out, then magazine in a quarter of a second later: two short, quiet clicks.
  reload: {
    gain: 0.22,
    tone: { type: "square", f0: 1400, f1: 700, dur: 0.03, vol: 0.6 },
    tone2: { type: "square", f0: 1000, f1: 520, dur: 0.04, vol: 0.8, delay: 0.25 },
  },
  // A soft rising tone with a higher echo, like a wrap being tied off.
  heal: {
    gain: 0.2,
    tone: { type: "sine", f0: 420, f1: 640, dur: 0.22, vol: 0.8 },
    tone2: { type: "sine", f0: 630, f1: 840, dur: 0.2, vol: 0.5, delay: 0.1 },
  },
};

export interface Sound {
  /** Create the audio context and switch sound on. Call from a click or tap handler. */
  enable(): boolean;
  /** Mute or unmute. Does nothing audible until `enable()` was called once. */
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
  /**
   * Sounds for this frame's events as heard by `viewer`. Returns the heard-not-seen rings the events
   * produced, also with sound off. Own sounds are full volume; no viewer means no sound.
   */
  handle(events: readonly FxEvent[], viewer: Viewer | null, now: number): Ring[];
  /** Drops everything still playing; a restored game plays no old sounds. */
  clear(): void;
  /** Stop and release the audio context. */
  destroy(): void;
}

export interface SoundOptions {
  /** For tests: makes the context. Default: `new AudioContext()`. */
  createContext?: () => AudioContext;
}

/** The heard-not-seen ring of one event, or null (seen, too far, or a kind that leaves none). */
export function ringOf(ev: FxEvent, viewer: Viewer | null): Ring | null {
  if (!viewer || ev.seen || ev.own) return null;
  const base = RINGS[ev.kind];
  if (base === undefined) return null;
  const dx = ev.x - viewer.pos.x;
  const dy = ev.y - viewer.pos.y;
  const dist = Math.hypot(dx, dy);
  const reach = REACH[ev.kind];
  if (dist > reach) return null;
  const loud = ev.kind === "shot" ? (GUN_STRENGTH[ev.value] ?? 0.7) : base;
  const strength = Math.min(1, Math.max(0.1, loud * (1 - dist / reach)));
  return { x: ev.x, y: ev.y, angle: Math.atan2(dy, dx), dist, strength };
}

export function createSound(options: SoundOptions = {}): Sound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let out: AudioNode | null = null;
  let noise: AudioBuffer | null = null;
  let on = false;
  let voices = 0;
  let lastStep = -1e9;

  function makeMaster(): void {
    if (!ctx || !out) return;
    master?.disconnect();
    master = ctx.createGain();
    master.gain.value = on ? 0.7 : 0;
    master.connect(out);
  }

  function enable(): boolean {
    try {
      if (!ctx) {
        ctx = options.createContext ? options.createContext() : new AudioContext();
        const comp = ctx.createDynamicsCompressor();
        comp.connect(ctx.destination);
        out = comp;
        const len = Math.floor(ctx.sampleRate * 0.8);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noise.getChannelData(0);
        let seed = 12345;
        for (let i = 0; i < len; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          data[i] = (seed / 2147483648 - 1) * 0.9;
        }
      }
      if (on && master) {
        // Already running (every tap calls this): do not rebuild the master, that cuts off sounds.
        if (ctx.state === "suspended") void ctx.resume();
        return true;
      }
      on = true;
      makeMaster();
      void ctx.resume();
      return true;
    } catch {
      ctx = null;
      on = false;
      return false;
    }
  }

  function play(v: Voice, vol: number, pan: number): void {
    if (!ctx || !master || !noise || voices >= MAX_VOICES) return;
    const c = ctx;
    const t0 = c.currentTime;
    let dest: AudioNode = master;
    if (typeof c.createStereoPanner === "function" && Math.abs(pan) > 0.01) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      p.connect(master);
      dest = p;
    }
    const level = v.gain * vol;
    const end = (n: AudioScheduledSourceNode) => {
      voices++;
      n.onended = () => {
        voices = Math.max(0, voices - 1);
      };
    };
    if (v.noise) {
      const n = v.noise;
      const src = c.createBufferSource();
      src.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = n.type;
      f.frequency.setValueAtTime(n.f0, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, n.f1), t0 + n.dur);
      const g = c.createGain();
      g.gain.setValueAtTime(level * n.vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
      src.connect(f).connect(g).connect(dest);
      src.start(t0);
      src.stop(t0 + n.dur + 0.02);
      end(src);
    }
    for (const tn of [v.tone, v.tone2]) {
      if (!tn) continue;
      const delay = tn.delay ?? 0;
      const osc = c.createOscillator();
      osc.type = tn.type;
      osc.frequency.setValueAtTime(tn.f0, t0 + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, tn.f1), t0 + delay + tn.dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.setValueAtTime(level * tn.vol, t0 + delay);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + tn.dur);
      osc.connect(g).connect(dest);
      osc.start(t0 + delay);
      osc.stop(t0 + delay + tn.dur + 0.02);
      end(osc);
    }
  }

  return {
    enable,
    setEnabled(next) {
      on = next && ctx !== null;
      if (master) master.gain.value = on ? 0.7 : 0;
    },
    get enabled() {
      return on;
    },
    handle(events, viewer, now) {
      const rings: Ring[] = [];
      for (const ev of events) {
        const ring = ringOf(ev, viewer);
        if (ring) rings.push(ring);
        if (!on || !ctx || !viewer || ev.kind === "lid") continue;
        const reach = REACH[ev.kind];
        const dx = ev.x - viewer.pos.x;
        const dy = ev.y - viewer.pos.y;
        const dist = ev.own ? 0 : Math.hypot(dx, dy);
        if (dist >= reach) continue;
        // Steps of others only when close, and not in a crowd.
        if (ev.kind === "step") {
          if (!ev.own && dist > 9) continue;
          if (now - lastStep < STEP_GAP_MS) continue;
          lastStep = now;
        }
        const vol = (1 - dist / reach) ** 1.5;
        if (vol < 0.02) continue;
        const pan = ev.own ? 0 : Math.max(-1, Math.min(1, dx / 18));
        const voice = ev.kind === "shot" ? SHOT_VOICES[ev.value] : OTHER_VOICES[ev.kind];
        if (voice) play(voice, vol, pan);
      }
      return rings;
    },
    clear() {
      voices = 0;
      makeMaster();
    },
    destroy() {
      on = false;
      master?.disconnect();
      master = null;
      void ctx?.close();
      ctx = null;
      out = null;
      noise = null;
    },
  };
}

/** Radius a ring grows to, in world units, for a strength 0..1 (matches the animator). */
export function ringRadius(strength: number): number {
  const r = heardRing.radiusTw;
  return r.near + (r.far - r.near) * strength;
}
