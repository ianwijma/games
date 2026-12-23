/**
 * Plays the blocks of a tune (`arrange.ts`) on an audio context: notes are handed to the context a
 * little ahead of time, so a slow frame is never heard. One oscillator per note, about 15 a second.
 */
import { SOUND } from "../../tuning";
import { type Block, levelAt, levelsOf, type Point } from "./arrange";
import { type Layer, playLayer } from "./synth";
import { barSeconds, hzOf, type Note, type Score, scoreOf, type Tune } from "./tunes";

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
  /** Hands over every note that starts from `now` up to `until`; what is already late is left out. */
  schedule(now: number, until: number): void;
  /** Seconds from the start of the tune's phase at this context time. */
  position(now: number): number;
  /** Fades out over `fade` seconds from `now`. Schedule nothing after this. */
  stop(now: number, fade: number): void;
  /** Lets go of the output at once: whatever still sounds is cut off. */
  dispose(): void;
}

/** One thing to start: a note or a drum. */
interface Cue {
  /** Seconds from the start of the phase. */
  at: number;
  play(t: number): void;
}

/**
 * Starts at context time `at`, at the last bar line at or before `from` (seconds from the start of
 * the phase), fading in over `fade` seconds. So it never comes in halfway a note.
 */
export function playTune(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  tune: Tune,
  blocks: readonly Block[],
  at: number,
  fade: number,
  from = 0,
): TunePlayer {
  const bar = barSeconds(tune);
  const begin = Math.floor(from / bar + 1e-6) * bar;
  /** The context time of the start of the phase. */
  const zero = at - begin;

  const bus = ctx.createGain();
  bus.gain.setValueAtTime(fade > 0 ? 0 : tune.level, at);
  if (fade > 0) bus.gain.linearRampToValueAtTime(tune.level, at + fade);
  bus.connect(out);

  // The fades into and out of the rests, as far as they are still to come.
  const levels = levelsOf(blocks, SOUND.musicRestFadeSeconds);
  const faded = (points: readonly Point[]): GainNode => {
    const node = ctx.createGain();
    node.gain.setValueAtTime(levelAt(points, begin), at);
    for (const p of points) {
      if (p.at > begin) node.gain.linearRampToValueAtTime(p.level, zero + p.at);
    }
    node.connect(bus);
    return node;
  };
  const band = faded(levels.band);
  const bassLevel = faded(levels.bass);

  const leadOut = ctx.createBiquadFilter();
  leadOut.type = "lowpass";
  leadOut.frequency.value = 2600;
  leadOut.connect(band);
  // A quiet echo three sixteenths later makes the few voices sound wider.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 45 / tune.bpm;
  const back = ctx.createGain();
  back.gain.value = 0.22;
  leadOut.connect(echo).connect(back).connect(band);
  const bassOut = ctx.createBiquadFilter();
  bassOut.type = "lowpass";
  bassOut.frequency.value = 1100;
  bassOut.connect(bassLevel);
  const drumOut = ctx.createGain();
  drumOut.gain.value = tune.drumVolume;
  drumOut.connect(band);

  const leadWave = pulse(ctx, tune.leadDuty);
  const thin = pulse(ctx, 0.25);

  /** `keep` is how much of the level is left at the end of a note. */
  const cue = (
    block: Block,
    note: Note,
    wave: PeriodicWave,
    to: AudioNode,
    volume: number,
    keep: number,
  ): Cue => ({
    at: block.at + note.at,
    play(t) {
      const vol = volume;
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
    },
  });

  const scores = new Map<string, Score>();
  function cuesOf(block: Block): Cue[] {
    if (block.section === null) return [];
    const score = scores.get(block.section) ?? scoreOf(tune, block.section);
    scores.set(block.section, score);
    const cues: Cue[] = [];
    const has = (part: Block["parts"][number]) => block.parts.includes(part);
    if (has("lead")) {
      const vol = tune.leadVolume;
      for (const n of score.lead) cues.push(cue(block, n, leadWave, leadOut, vol, 0.45));
    }
    if (has("arp")) {
      for (const n of score.arp) cues.push(cue(block, n, thin, leadOut, tune.arpVolume, 0.12));
    }
    if (has("bass")) {
      for (const n of score.bass) cues.push(cue(block, n, thin, bassOut, tune.bassVolume, 0.4));
    }
    if (has("drums")) {
      for (const hit of score.drums) {
        cues.push({
          at: block.at + hit.at,
          play: (t) => {
            for (const layer of DRUMS[hit.drum]) playLayer(ctx, drumOut, noise, layer, t);
          },
        });
      }
    }
    return cues.sort((a, b) => a.at - b.at);
  }

  // The block being handed over; the ones that ended before `begin` are skipped.
  let block = blocks.findIndex((b) => b.at + b.seconds > begin + 1e-6);
  if (block < 0) block = blocks.length;
  let cues: Cue[] | null = null;
  let next = 0;

  function schedule(now: number, until: number): void {
    for (;;) {
      const b = blocks[block];
      if (!b || zero + b.at >= until) return;
      if (!cues) {
        cues = cuesOf(b);
        next = cues.findIndex((c) => c.at >= begin - 1e-6);
        if (next < 0) next = cues.length;
      }
      for (; next < cues.length; next++) {
        const c = cues[next] as Cue;
        if (zero + c.at >= until) return;
        if (zero + c.at >= now) c.play(zero + c.at);
      }
      block++;
      cues = null;
    }
  }

  return {
    schedule,
    position: (now) => Math.max(begin, now - zero),
    stop(now, fadeOut) {
      // The notes of the whole fade: with only the lookahead it would end in a cut.
      schedule(now, now + fadeOut);
      // Worked out, not read: a browser may not report a gain that is still fading in.
      const reached = fade > 0 ? Math.min(1, Math.max(0, (now - at) / fade)) : 1;
      const level = tune.level * reached;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(level, now);
      bus.gain.linearRampToValueAtTime(0, now + fadeOut);
    },
    dispose: () => bus.disconnect(),
  };
}
