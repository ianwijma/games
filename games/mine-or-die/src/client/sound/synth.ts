/**
 * Layers of oscillators and noise with simple envelopes, on any audio context: the live one, or an
 * offline one that turns a patch into a buffer once, so playing it later costs one buffer source.
 */

export interface Layer {
  /** "noise" is filtered noise; the rest are oscillator shapes. */
  wave: "sine" | "triangle" | "square" | "sawtooth" | "noise";
  /** Seconds after the start of the patch. */
  at?: number;
  dur: number;
  /** Start and end frequency: of the tone, or of the filter for noise. */
  f0: number;
  f1?: number;
  vol: number;
  /** Seconds to full level. */
  attack?: number;
  /** Seconds at full level before it falls. */
  hold?: number;
  /** Falls in a straight line, not fast at first: for the ends of loops, which overlap. */
  even?: boolean;
  /** Noise: the filter (default bandpass). A tone gets a lowpass at `cut`. */
  filter?: "lowpass" | "bandpass" | "highpass";
  q?: number;
  cut?: number;
}

const NOISE_SECONDS = 2;
const ATTACK = 0.004;
/** Where an exponential fall stops before the last straight bit to zero, as a part of the level. */
const FLOOR = 0.003;

/** Two seconds of noise, the same every time. */
export function noiseOf(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, NOISE_SECONDS * ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 20261223;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return buffer;
}

export function playLayer(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  layer: Layer,
  start: number,
): void {
  const t = start + (layer.at ?? 0);
  const end = t + layer.dur;
  const f1 = layer.f1 ?? layer.f0;

  const env = ctx.createGain();
  const full = t + (layer.attack ?? ATTACK);
  const fall = Math.max(full, Math.min(end - 0.006, full + (layer.hold ?? 0)));
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(layer.vol, full);
  env.gain.setValueAtTime(layer.vol, fall);
  if (!layer.even) env.gain.exponentialRampToValueAtTime(layer.vol * FLOOR, end - 0.005);
  env.gain.linearRampToValueAtTime(0, end);
  env.connect(out);

  if (layer.wave === "noise") {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = layer.filter ?? "bandpass";
    filter.Q.value = layer.q ?? 0.8;
    filter.frequency.setValueAtTime(layer.f0, t);
    filter.frequency.exponentialRampToValueAtTime(f1, end);
    source.connect(filter).connect(env);
    // Another stretch of the noise per layer, so two layers never sound the same.
    source.start(t, ((layer.at ?? 0) * 3.7 + layer.f0 / 977) % NOISE_SECONDS);
    source.stop(end);
    return;
  }
  const osc = ctx.createOscillator();
  osc.type = layer.wave;
  osc.frequency.setValueAtTime(layer.f0, t);
  osc.frequency.exponentialRampToValueAtTime(f1, end);
  if (layer.cut) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = layer.cut;
    osc.connect(filter).connect(env);
  } else {
    osc.connect(env);
  }
  osc.start(t);
  osc.stop(end);
}

export type MakeOffline = (length: number, sampleRate: number) => OfflineAudioContext;

/** How long a patch sounds. */
export const lengthOf = (layers: readonly Layer[]): number =>
  Math.max(...layers.map((l) => (l.at ?? 0) + l.dur));

/**
 * A patch as a buffer, at the sample rate of `noise` (`noiseOf`). With `loop` (seconds) the buffer is exactly that long and what sounds past
 * its end is laid over its start, so it repeats without a seam.
 */
export async function bake(
  layers: readonly Layer[],
  noise: AudioBuffer,
  makeOffline: MakeOffline,
  loop?: number,
): Promise<AudioBuffer> {
  const { sampleRate } = noise;
  const whole = Math.ceil(lengthOf(layers) * sampleRate) + 1;
  const ctx = makeOffline(whole, sampleRate);
  for (const layer of layers) playLayer(ctx, ctx.destination, noise, layer, 0);
  const buffer = await ctx.startRendering();
  if (loop === undefined) return buffer;
  const size = Math.round(loop * sampleRate);
  const from = buffer.getChannelData(0);
  const looped = ctx.createBuffer(1, size, sampleRate);
  const into = looped.getChannelData(0);
  for (let i = 0; i < from.length; i++) into[i % size] = (into[i % size] ?? 0) + (from[i] ?? 0);
  return looped;
}
