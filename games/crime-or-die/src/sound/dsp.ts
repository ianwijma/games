/**
 * The workshop where every sound of the game is made: noise, tones and voices on a piece of tape, as plain numbers. No files,
 * no browser and no dice, so a worker can do it and a test can look at what comes out.
 */

/** Samples in a second. Nothing here needs more, and it is a quarter less work than what a browser plays. */
export const RATE = 32000;
const TAU = Math.PI * 2;
const { PI, abs, exp, floor, max, min, sin, tan, tanh } = Math;

/** Noise that is the same every time. */
export class Dice {
  constructor(private seed = 1) {}
  /** From 0 to 1. */
  next(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  /** Between these two. */
  of(from: number, to: number): number {
    return from + (to - from) * this.next();
  }
}

export interface Part {
  /** Seconds after the start of the tape, how long it lasts, and how loud it is at its loudest. */
  at?: number;
  lasts: number;
  loud: number;
  /** Seconds until it is that loud, and how long it stays so before it falls. */
  attack?: number;
  hold?: number;
  /** How quickly it falls: 0 is a straight line, 5 is a bell, 12 is a tick. */
  falls?: number;
}
export type Pass = "low" | "band" | "high";
export interface Hiss extends Part {
  pass: Pass;
  /** Hertz where the filter begins and ends, and how narrow it is. */
  from: number;
  to?: number;
  q?: number;
}
export interface Tone extends Part {
  shape?: "sine" | "saw" | "square" | "triangle";
  /** Hertz where it begins and ends, and how soon it is there: 1 is evenly, 4 is at once. */
  from: number;
  to?: number;
  bends?: number;
  /** Trembles so often in a second, and by which part of the pitch. */
  wobble?: readonly [hertz: number, part: number];
  /** Nothing above this many hertz. */
  cut?: number;
}
/** The three notes a mouth makes of a voice, for every vowel. */
const VOWELS = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [290, 2250, 3010],
  o: [570, 840, 2410],
  u: [320, 870, 2240],
} as const;
export type Vowel = keyof typeof VOWELS;
export interface Voice extends Part {
  /** How high the voice is over its time, in hertz, evenly spread. */
  pitch: readonly number[];
  /** What it says, evenly spread too. */
  says: readonly Vowel[];
  /** 1 is a big man, 1.2 is a child. */
  head?: number;
  /** How much of it is only breath, from 0 to 1. */
  breath?: number;
}

/** How loud a part is after `t` seconds, from 0 to 1. */
export function levelAt(
  { lasts, attack = 0.002, hold = 0, falls = 5 }: Omit<Part, "loud">,
  t: number,
): number {
  if (t < 0 || t >= lasts) return 0;
  if (t < attack) return t / attack;
  const from = attack + hold;
  if (t < from) return 1;
  const u = (t - from) / max(1e-6, lasts - from);
  if (falls < 0.01) return 1 - u;
  const end = exp(-falls);
  return (exp(-falls * u) - end) / (1 - end);
}
/** Somewhere on a list that is spread evenly, from 0 to 1. */
function along(list: readonly number[], u: number): number {
  const at = min(0.9999, max(0, u)) * (list.length - 1);
  const k = floor(at);
  const a = list[k] ?? 0;
  return a + ((list[k + 1] ?? a) - a) * (at - k);
}

/** A filter that can move while it works. */
class Filter {
  private a = 0;
  private b = 0;
  private g = 0;
  private k = 1;
  private h = 1;
  tune(hertz: number, q = 0.7) {
    this.g = tan(PI * min(0.45, max(0.0002, hertz / RATE)));
    this.k = 1 / q;
    this.h = 1 / (1 + this.g * (this.g + this.k));
  }
  run(x: number, pass: Pass): number {
    const v3 = x - this.b;
    const v1 = this.h * (this.a + this.g * v3);
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    return pass === "low" ? v2 : pass === "band" ? v1 * this.k : x - this.k * v1 - v2;
  }
}
/** Samples between two moves of a filter or a pitch. Nobody hears the steps. */
const MOVES = 16;

/** Takes the edge off a jump in a wave, or it would ring in a way that no instrument does. */
function edge(phase: number, step: number): number {
  if (phase < step) {
    const t = phase / step;
    return t + t - t * t - 1;
  }
  if (phase > 1 - step) {
    const t = (phase - 1) / step;
    return t * t + t + t + 1;
  }
  return 0;
}
function wave(shape: Tone["shape"], phase: number, step: number): number {
  if (shape === "saw") return 2 * phase - 1 - edge(phase, step);
  if (shape === "square") {
    const half = phase < 0.5 ? phase + 0.5 : phase - 0.5;
    return (phase < 0.5 ? 1 : -1) + edge(phase, step) - edge(half, step);
  }
  if (shape === "triangle") return 1 - 4 * abs(phase - 0.5);
  return sin(phase * TAU);
}

/** A piece of tape that sounds are laid on, one over the other. */
export class Tape {
  readonly data: Float32Array;
  private readonly dice: Dice;
  constructor(seconds: number, seed = 1) {
    this.data = new Float32Array(Math.ceil(seconds * RATE));
    this.dice = new Dice(seed * 7919 + 17);
  }
  get seconds(): number {
    return this.data.length / RATE;
  }

  /** Noise through a filter: wind, a blast, a step. */
  hiss(p: Hiss): this {
    const { at = 0, lasts, loud, pass, from, to = from, q = 0.7 } = p;
    const { data, dice } = this;
    const filter = new Filter();
    const [first, many] = [floor(at * RATE), floor(lasts * RATE)];
    for (let i = 0; i < many; i++) {
      if (i % MOVES === 0) filter.tune(from * (to / from) ** (i / many), q);
      const x = filter.run(dice.next() * 2 - 1, pass);
      const n = first + i;
      if (n >= 0 && n < data.length) data[n] = (data[n] ?? 0) + x * loud * levelAt(p, i / RATE);
    }
    return this;
  }

  /** One note, that can fall or rise. */
  tone(p: Tone): this {
    const { at = 0, lasts, loud, from, to = from, bends = 1, wobble, cut, shape } = p;
    const { data } = this;
    const filter = cut ? new Filter() : null;
    if (cut) filter?.tune(cut);
    const [first, many] = [floor(at * RATE), floor(lasts * RATE)];
    let [phase, step] = [0, from / RATE];
    for (let i = 0; i < many; i++) {
      if (i % MOVES === 0) {
        const u = 1 - (1 - i / many) ** bends;
        const shakes = wobble ? 1 + wobble[1] * sin((TAU * wobble[0] * i) / RATE) : 1;
        step = (from * (to / from) ** u * shakes) / RATE;
      }
      const x = wave(shape, phase, step);
      phase += step;
      if (phase >= 1) phase -= 1;
      const n = first + i;
      const y = (filter ? filter.run(x, "low") : x) * loud * levelAt(p, i / RATE);
      if (n >= 0 && n < data.length) data[n] = (data[n] ?? 0) + y;
    }
    return this;
  }

  /** Something hard that is hit: many notes that have nothing to do with each other, and the high ones end first. */
  ring(p: Part & { notes: readonly number[]; spread?: number }): this {
    const { notes, loud, lasts, spread = 0 } = p;
    notes.forEach((hertz, k) => {
      const own = this.dice.of(1 - spread, 1 + spread);
      const short = lasts * (0.35 + 0.65 / (1 + k * 0.5)) * this.dice.of(0.8, 1);
      const each = (loud / Math.sqrt(notes.length)) * this.dice.of(0.6, 1);
      this.tone({ falls: 5, ...p, lasts: short, loud: each, from: hertz * own });
    });
    return this;
  }

  /** Somebody shouts, or says something that nobody can follow. */
  voice(p: Voice): this {
    const { at = 0, lasts, loud, pitch, says, head = 1, breath = 0.12 } = p;
    const { data, dice } = this;
    const filters = [new Filter(), new Filter(), new Filter()] as const;
    const parts = [1, 0.62, 0.3] as const;
    const soft = new Filter();
    soft.tune(3600);
    const [first, many] = [floor(at * RATE), floor(lasts * RATE)];
    let [phase, step] = [0, 0];
    for (let i = 0; i < many; i++) {
      if (i % MOVES === 0) {
        const u = i / many;
        // No voice is steady.
        const shakes = 1 + 0.012 * sin((TAU * 6.1 * i) / RATE) + 0.01 * (dice.next() - 0.5);
        step = (along(pitch, u) * shakes) / RATE;
        filters.forEach((f, k) => {
          const hertz = along(
            says.map((v) => VOWELS[v][k as 0 | 1 | 2]),
            u,
          );
          f.tune(hertz * head, 7 + k * 3);
        });
      }
      const throat = wave("saw", phase, step) * (1 - breath) + (dice.next() * 2 - 1) * breath * 2;
      phase += step;
      if (phase >= 1) phase -= 1;
      let y = 0;
      for (let k = 0; k < 3; k++) y += (filters[k]?.run(throat, "band") ?? 0) * (parts[k] ?? 0);
      const n = first + i;
      y = soft.run(y, "low") * loud * levelAt(p, i / RATE);
      if (n >= 0 && n < data.length) data[n] = (data[n] ?? 0) + y;
    }
    return this;
  }

  /** Lays another tape over this one. Round the end, when this one is a loop. */
  lay(other: Tape | Float32Array, loud = 1, at = 0, round = false): this {
    const from = other instanceof Tape ? other.data : other;
    const { data } = this;
    const first = floor(at * RATE);
    for (let i = 0; i < from.length; i++) {
      const n = round ? (first + i) % data.length : first + i;
      if (n < data.length) data[n] = (data[n] ?? 0) + (from[i] ?? 0) * loud;
    }
    return this;
  }

  /** Too loud for the tape: that makes it fat. */
  drive(much: number): this {
    const { data } = this;
    const whole = tanh(much);
    for (let i = 0; i < data.length; i++) data[i] = tanh((data[i] ?? 0) * much) / whole;
    return this;
  }
  /** Everything on it goes through one more filter. On a loop it goes round twice, so the end still fits the start. */
  through(pass: Pass, hertz: number, q = 0.7, round = false): this {
    const { data } = this;
    const filter = new Filter();
    filter.tune(hertz, q);
    if (round) for (const x of data) filter.run(x, pass);
    for (let i = 0; i < data.length; i++) data[i] = filter.run(data[i] ?? 0, pass);
    return this;
  }
  /**
   * It comes back from the houses, `after` so many seconds: dull, and from everywhere, or it would stutter. `loud`: the
   * loudest of it, compared with the loudest of the sound itself.
   */
  echo(after: number, seconds: number, loud: number): this {
    const late = new Tape(this.seconds).lay(this.around(seconds, 1.7), 1, after);
    late.through("low", 1700);
    return this.lay(late, (loud * peakOf(this.data)) / (peakOf(late.data) || 1));
  }
  /** The room it is in. */
  room(seconds: number, loud: number): this {
    const wet = this.around(seconds, 1);
    return this.lay(wet, (loud * peakOf(this.data)) / (peakOf(wet) || 1));
  }
  /** Many small echoes at once, so nobody hears one of them. `size`: 1 is a shop, 2 is a street. */
  private around(seconds: number, size: number): Float32Array {
    const { data } = this;
    const wet = new Float32Array(data.length);
    for (const short of [1021, 1201, 1373, 1553]) {
      const far = floor(short * size);
      const line = new Float32Array(far);
      // So much is left every time round that it is gone after so many seconds.
      const keeps = 10 ** ((-3 * far) / (seconds * RATE));
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const out = line[i % far] ?? 0;
        last += (out - last) * 0.55;
        line[i % far] = (data[i] ?? 0) + last * keeps;
        wet[i] = (wet[i] ?? 0) + out * 0.25;
      }
    }
    for (const far of [347, 211, 73]) {
      const line = new Float32Array(far);
      for (let i = 0; i < wet.length; i++) {
        const [x, old] = [wet[i] ?? 0, line[i % far] ?? 0];
        const y = old - 0.6 * x;
        line[i % far] = x + 0.6 * y;
        wet[i] = y;
      }
    }
    return wet;
  }

  /** As loud as it goes, and silent at both ends, so nothing ticks. */
  finish(peak = 0.9): Float32Array {
    const { data } = this;
    const edge = min(floor(RATE * 0.006), data.length >> 2);
    for (let i = 0; i < edge; i++) {
      const k = data.length - 1 - i;
      data[k] = (data[k] ?? 0) * (i / edge);
    }
    data[0] = 0;
    return scaled(data, peak);
  }
  /** As loud as it goes. For a tape whose end fits its start already. */
  finishLoop(peak = 0.9): Float32Array {
    return scaled(this.data, peak);
  }
  /**
   * A loop: what is left of the tape after `seconds` is laid over its start. For noise both keep their power, for a tone
   * that is the same there already it is a straight line.
   */
  loop(seconds: number, peak = 0.9, tonal = false): Float32Array {
    const { data } = this;
    const size = floor(seconds * RATE);
    const over = min(size, data.length - size);
    const out = data.slice(0, size);
    for (let i = 0; i < over; i++) {
      const u = i / over;
      const [comes, goes] = tonal ? [u, 1 - u] : [sin((u * PI) / 2), sin(((1 - u) * PI) / 2)];
      out[i] = (data[i] ?? 0) * comes + (data[size + i] ?? 0) * goes;
    }
    return scaled(out, peak);
  }
}

export function peakOf(data: Float32Array): number {
  let most = 0;
  for (const x of data) most = max(most, abs(x));
  return most;
}
function scaled(data: Float32Array, peak: number): Float32Array {
  const most = peakOf(data);
  if (most > 0) for (let i = 0; i < data.length; i++) data[i] = ((data[i] ?? 0) * peak) / most;
  return data;
}

/** What a cylinder does every time it fires: a few notes that die out, and a bit of noise. */
export interface Fires {
  /** Seconds the loop lasts, and how often it fires in a second. */
  seconds: number;
  hertz: number;
  /** How hard every cylinder goes in turn, and how much later than evenly it is, as a part of the time between two. */
  strokes: readonly (readonly [hard: number, late: number])[];
  /** What the exhaust makes of it: hertz, seconds until it is gone, and how loud. */
  pipes: readonly (readonly [hertz: number, lasts: number, loud: number])[];
  /** Noise with every stroke: how loud, and hertz. */
  knock?: readonly [loud: number, hertz: number];
  seed?: number;
}
/** An engine that runs evenly, as a loop without a seam. Play it faster and it revs higher. */
export function engine({ seconds, hertz, strokes, pipes, knock, seed = 3 }: Fires): Tape {
  // A whole number of times round, or the loop would stumble.
  const rounds = max(1, Math.round((seconds * hertz) / strokes.length));
  const all = rounds * strokes.length;
  const tape = new Tape(all / hertz, seed);
  const { data } = tape;
  const dice = new Dice(seed * 101);
  const long = max(...pipes.map(([, lasts]) => lasts));
  const noise = new Filter();
  if (knock) noise.tune(knock[1], 1.4);
  for (let n = 0; n < all; n++) {
    const [hard, late] = strokes[n % strokes.length] ?? [1, 0];
    const start = ((n + late + dice.of(-0.012, 0.012)) / hertz) * RATE;
    const force = hard * dice.of(0.9, 1.1);
    for (let i = 0; i < long * RATE; i++) {
      const t = i / RATE;
      let y = 0;
      for (const [hz, lasts, loud] of pipes) {
        if (t < lasts * 1.5) y += sin(TAU * hz * t) * loud * exp((-5 * t) / lasts);
      }
      if (knock && t < 0.02) {
        y += noise.run(dice.next() * 2 - 1, "band") * knock[0] * exp(-t * 260);
      }
      const k = (((floor(start) + i) % data.length) + data.length) % data.length;
      data[k] = (data[k] ?? 0) + y * force * min(1, i / 20);
    }
  }
  return tape;
}
