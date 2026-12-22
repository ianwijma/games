/**
 * Plays one tune on an audio context: notes are handed to the context a little ahead of time, so a
 * slow frame is never heard. One oscillator per note, about 15 notes a second.
 */
import { type Layer, playLayer } from "./synth";
import { hzOf, type Note, scoreOf, type Tune } from "./tunes";

const DRUMS: Readonly<Record<"k" | "s" | "h", readonly Layer[]>> = {
  // The kick starts high and has a click, or a phone speaker would not play it.
  k: [
    { wave: "triangle", dur: 0.14, f0: 340, f1: 55, vol: 1 },
    { wave: "noise", dur: 0.02, f0: 1500, vol: 0.4 },
  ],
  s: [
    { wave: "noise", dur: 0.12, f0: 1900, f1: 1400, vol: 0.8, q: 0.6 },
    { wave: "triangle", dur: 0.07, f0: 330, f1: 180, vol: 0.5 },
  ],
  h: [{ wave: "noise", dur: 0.035, f0: 5200, vol: 0.35, q: 0.7 }],
};

/** A pulse wave of this duty, from its first 24 harmonics. */
function pulse(ctx: BaseAudioContext, duty: number): PeriodicWave {
  const real = new Float32Array(25);
  const imag = new Float32Array(25);
  for (let n = 1; n < 25; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
  return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
}

export interface TunePlayer {
  /** Hands over every note that starts before this context time. */
  schedule(until: number): void;
  /** Seconds into the loop at this context time. */
  position(now: number): number;
  /** Fades out from `at` over `fade` seconds and lets go of everything. */
  stop(at: number, fade: number): void;
}

/** Starts `tune` at context time `at`, `from` seconds into its loop, fading in over `fade`. */
export function playTune(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  tune: Tune,
  at: number,
  fade: number,
  from = 0,
): TunePlayer {
  const score = scoreOf(tune);
  const bus = ctx.createGain();
  bus.gain.setValueAtTime(fade > 0 ? 0 : tune.level, at);
  if (fade > 0) bus.gain.linearRampToValueAtTime(tune.level, at + fade);
  bus.connect(out);

  const leadOut = ctx.createBiquadFilter();
  leadOut.type = "lowpass";
  leadOut.frequency.value = 2600;
  leadOut.connect(bus);
  // A quiet echo three sixteenths later makes the few voices sound wider.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 45 / tune.bpm;
  const back = ctx.createGain();
  back.gain.value = 0.22;
  leadOut.connect(echo).connect(back).connect(bus);
  const bassOut = ctx.createBiquadFilter();
  bassOut.type = "lowpass";
  bassOut.frequency.value = 1100;
  bassOut.connect(bus);
  const drumOut = ctx.createGain();
  drumOut.gain.value = tune.drumVolume;
  drumOut.connect(bus);

  const leadWave = pulse(ctx, tune.leadDuty);
  const thin = pulse(ctx, 0.25);
  const started = at - from;
  const live = new Set<OscillatorNode>();

  /** `keep` is how much of the level is left at the end of a note. */
  const play = (
    note: Note,
    t: number,
    wave: PeriodicWave,
    to: AudioNode,
    vol: number,
    keep: number,
  ) => {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.value = hzOf(note.midi);
    const env = ctx.createGain();
    // A small gap before the next note keeps repeated notes apart.
    const end = t + note.dur * 0.94;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.008);
    env.gain.exponentialRampToValueAtTime(vol * keep, end - 0.012);
    env.gain.linearRampToValueAtTime(0, end);
    osc.connect(env).connect(to);
    osc.start(t);
    osc.stop(end);
    live.add(osc);
    osc.onended = () => {
      live.delete(osc);
      env.disconnect();
    };
  };

  interface Cursor {
    items: readonly { at: number }[];
    next: number;
    round: number;
    put: (i: number, t: number) => void;
  }
  const cursor = (
    items: readonly { at: number }[],
    put: (i: number, t: number) => void,
  ): Cursor => {
    const first = items.findIndex((item) => item.at >= from);
    return first < 0 ? { items, next: 0, round: 1, put } : { items, next: first, round: 0, put };
  };
  const noteCursor = (
    notes: readonly Note[],
    wave: PeriodicWave,
    to: AudioNode,
    vol: number,
    keep: number,
  ) =>
    cursor(notes, (i, t) => {
      const note = notes[i];
      if (note) play(note, t, wave, to, vol, keep);
    });
  const cursors = [
    noteCursor(score.lead, leadWave, leadOut, tune.leadVolume, 0.45),
    noteCursor(score.arp, thin, leadOut, tune.arpVolume, 0.12),
    noteCursor(score.bass, thin, bassOut, tune.bassVolume, 0.4),
    cursor(score.drums, (i, t) => {
      const hit = score.drums[i];
      if (hit) for (const layer of DRUMS[hit.drum]) playLayer(ctx, drumOut, noise, layer, t);
    }),
  ];

  return {
    schedule(until) {
      for (const c of cursors) {
        for (;;) {
          const item = c.items[c.next];
          if (!item) break;
          const t = started + c.round * score.loop + item.at;
          if (t >= until) break;
          c.put(c.next, t);
          c.next++;
          if (c.next === c.items.length) {
            c.next = 0;
            c.round++;
          }
        }
      }
    },
    position: (now) => Math.max(0, now - started) % score.loop,
    stop(when, fadeOut) {
      const level = bus.gain.value;
      bus.gain.cancelScheduledValues(when);
      bus.gain.setValueAtTime(level, when);
      bus.gain.linearRampToValueAtTime(0, when + fadeOut);
      for (const osc of live) osc.stop(when + fadeOut);
    },
  };
}
