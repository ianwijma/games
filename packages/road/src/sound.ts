/**
 * What a drive sounds like. No sound files: a motor with gears, the wind, and every car that you pass, each
 * worked out from what happens. The desk of `@games/stage` has hits and one soft hum; a motor that goes
 * through its gears, and wind, need more than that, so the road has a desk of its own.
 *
 * A sound that fails is a silence, never a broken game.
 */
import { ring, type Tones } from "@games/stage";
import type { Drive, Told } from "./drive";

/** Metres a second at which the next gear comes. The last one has no end. */
const GEARS = [28, 33, 37.5, 42, 47, 52, 57.5, 63, 69, 75.5, 83, 91, 100, 112] as const;
/** Which gear, and how hard the motor works in it, from 0 to 1. It does not go up and down around one speed. */
export function gearAt(speed: number, gear: number): { gear: number; revs: number } {
  let now = Math.max(1, Math.min(GEARS.length - 1, gear));
  while (now < GEARS.length - 1 && speed > (GEARS[now] as number)) now++;
  while (now > 1 && speed < (GEARS[now - 1] as number) * 0.93) now--;
  const [low, high] = [GEARS[now - 1] as number, GEARS[now] as number];
  return {
    gear: now,
    revs: Math.max(0, Math.min(1.1, (speed - low * 0.93) / (high - low * 0.93))),
  };
}
/** Near misses in a row climb this ladder, in half tones. */
const LADDER = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24] as const;

/** Metres between two joints in the road. */
const JOINT = 32;
const METAL: Record<"scrape" | "crash" | "glass" | "joint", Tones> = {
  joint: {
    tones: [
      [96, 0.8, 0.018],
      [240, 0.4, 0.009],
    ],
    tick: [0.7, 0.007, 0.8],
  },
  scrape: {
    tones: [
      [610, 0.5, 0.05],
      [1430, 0.35, 0.035],
      [2350, 0.2, 0.02],
    ],
    tick: [1, 0.06, 0.25],
  },
  crash: {
    tones: [
      [88, 1, 0.12],
      [210, 0.7, 0.09],
      [463, 0.5, 0.11],
      [1130, 0.25, 0.08],
    ],
    tick: [1.6, 0.13, 0.55],
  },
  glass: {
    tones: [
      [3100, 0.5, 0.05],
      [4700, 0.4, 0.04],
      [6300, 0.25, 0.03],
    ],
    tick: [0.3, 0.01, 0],
  },
};

/** A goal, further than ever, and a car or a street that is new. */
export type Tune = "goal" | "best" | "new";
const TUNES: Record<Tune, { notes: readonly number[]; apart: number; loud: number }> = {
  goal: { notes: [659, 880], apart: 0.09, loud: 0.16 },
  best: { notes: [523, 659, 784, 1047], apart: 0.075, loud: 0.2 },
  new: { notes: [523, 659, 784, 1047, 1319, 1568], apart: 0.09, loud: 0.2 },
};

/** So many seconds after the last picture a sound that goes on falls silent: a tab that nobody sees draws none. */
const LEFT_ALONE = 0.4;

export interface RoadSound {
  /** From a tap or a key: a browser only lets sound begin there. Call it on every one. */
  tap(): void;
  on: boolean;
  /** In every picture. `told` is what happened since the last one, `drives`: somebody is really playing. */
  play(drive: Drive, told: readonly Told[], drives: boolean): void;
  /** For something good. */
  tune(name: Tune): void;
  /** Quiet now: the page went away, or nobody drives. */
  hush(): void;
  dispose(): void;
}

function build(ctx: BaseAudioContext, volume: number) {
  const out = ctx.createGain();
  out.gain.value = volume;
  const press = ctx.createDynamicsCompressor();
  // Only for a crash: the rest has to keep its loud and its soft.
  press.threshold.value = -8;
  press.ratio.value = 8;
  out.connect(press).connect(ctx.destination);

  // Two seconds of noise, for wind, tyres and everything that whooshes.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let state = 77777;
  for (let i = 0; i < data.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    data[i] = (state >>> 0) / 2 ** 31 - 1;
  }
  const hits = Object.fromEntries(
    Object.entries(METAL).map(([name, tones]) => {
      const samples = ring(tones, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      return [name, buffer];
    }),
  ) as Record<keyof typeof METAL, AudioBuffer>;

  const gainOf = (value: number, to: AudioNode) => {
    const gain = ctx.createGain();
    gain.gain.value = value;
    gain.connect(to);
    return gain;
  };
  /** How loud a sound that goes on is from now on. It plans its silence too, and the next picture takes that back. */
  const goOn = (gain: AudioParam, loud: number, soon: number) => {
    const now = ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(loud, now, soon);
    gain.setTargetAtTime(0, now + LEFT_ALONE, 0.1);
  };
  const toneOf = (type: OscillatorType, hz: number, to: AudioNode) => {
    const tone = ctx.createOscillator();
    tone.type = type;
    tone.frequency.value = hz;
    tone.connect(to);
    tone.start();
    return tone;
  };

  // The motor: a firing tone, one half as high that makes it growl, and one above. Bent, so it bites.
  const motor = gainOf(0, out);
  const bright = ctx.createBiquadFilter();
  bright.type = "lowpass";
  bright.Q.value = 1.1;
  bright.connect(motor);
  const bend = ctx.createWaveShaper();
  bend.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 2.6));
  bend.connect(bright);
  const cylinders = (
    [
      ["sawtooth", 1, 0.5],
      ["square", 0.5, 0.42],
      ["sawtooth", 2.007, 0.16],
    ] as const
  ).map(([type, times, loud]) => ({ times, tone: toneOf(type, 80, gainOf(loud, bend)) }));

  const wind = gainOf(0, out);
  const whistle = ctx.createBiquadFilter();
  whistle.type = "bandpass";
  whistle.Q.value = 0.6;
  whistle.connect(wind);
  const air = ctx.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  air.connect(whistle);
  air.start();

  // The siren goes up and down by itself. Only how loud it is changes.
  const siren = gainOf(0, out);
  const far = ctx.createBiquadFilter();
  far.type = "lowpass";
  far.frequency.value = 1900;
  far.connect(siren);
  const wail = toneOf("triangle", 900, far);
  toneOf("sine", 2.6, gainOf(330, wail.frequency as unknown as AudioNode));

  /** Something short: noise through a filter that slides down, on one side. */
  const whoosh = (
    at: number,
    side: number,
    from: number,
    to: number,
    long: number,
    loud: number,
  ) => {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + long);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + long * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(side * 0.5, at);
    pan.pan.linearRampToValueAtTime(side * 0.95, at + long);
    source.connect(filter).connect(gain).connect(pan).connect(out);
    source.start(at, (at * 0.37) % 1.5);
    source.stop(at + long + 0.05);
  };
  /** A tone that falls while it goes past: a horn, or the motor of somebody else. */
  const past = (
    at: number,
    side: number,
    type: OscillatorType,
    hz: number,
    long: number,
    loud: number,
  ) => {
    const tone = ctx.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(hz * 1.12, at);
    tone.frequency.setTargetAtTime(hz * 0.84, at + long * 0.25, long * 0.16);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.02);
    gain.gain.setValueAtTime(loud, at + long * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
    const pan = ctx.createStereoPanner();
    pan.pan.value = side * 0.8;
    tone.connect(filter).connect(gain).connect(pan).connect(out);
    tone.start(at);
    tone.stop(at + long + 0.05);
  };
  const hit = (what: keyof typeof METAL, at: number, loud: number, pitch = 1, side = 0) => {
    const source = ctx.createBufferSource();
    source.buffer = hits[what];
    source.playbackRate.value = pitch;
    const pan = ctx.createStereoPanner();
    pan.pan.value = side * 0.7;
    source.connect(gainOf(loud, pan));
    pan.connect(out);
    source.start(at);
  };
  const bell = (at: number, hz: number, loud: number) => {
    const gain = gainOf(0, out);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    for (const [times, part] of [
      [1, 1],
      [2.76, 0.2],
    ] as const) {
      const tone = ctx.createOscillator();
      tone.frequency.value = hz * times;
      tone.connect(gainOf(part, gain));
      tone.start(at);
      tone.stop(at + 0.52);
    }
  };

  let gear = 1;
  /** Until when the motor holds its breath between two gears. */
  let shifts = 0;
  /** It roars for a moment after a near miss. */
  let roar = 0;
  let before = ctx.currentTime;
  let joint = 0;
  return {
    out,
    play(drive: Drive, told: readonly Told[], drives: boolean) {
      const now = ctx.currentTime;
      const next = gearAt(drive.speed, gear);
      if (next.gear > gear && drives) {
        shifts = now + 0.12;
        whoosh(now + 0.03, 0, 900, 240, 0.14, 0.2);
      }
      gear = next.gear;
      roar *= Math.exp(-(now - before) / 0.35);
      before = now;
      const fast = Math.max(0, Math.min(1, drive.speed / 92));
      const runs = drives && !drive.over;
      // It works harder in a bend too, so your hands are in the sound.
      const works = roar + Math.min(1, Math.abs(drive.vx) / 14) * 0.25;
      const hz = 62 + 104 * next.revs + 4 * gear + 34 * works;
      for (const { tone, times } of cylinders)
        tone.frequency.setTargetAtTime(hz * times, now, 0.045);
      bright.frequency.setTargetAtTime(
        380 + 1300 * next.revs + 700 * fast + 1600 * works,
        now,
        0.04,
      );
      const pulls = now < shifts ? 0.15 : 1;
      const loud = (0.03 + 0.026 * next.revs + 0.045 * works) * pulls;
      goOn(motor.gain, runs ? loud : 0, runs ? 0.028 : 0.12);
      whistle.frequency.setTargetAtTime(300 + 1100 * fast, now, 0.1);
      goOn(wind.gain, runs ? 0.2 * fast ** 2.4 : 0, 0.12);
      // The joints of the road, under the front wheels and then the back ones: the faster, the quicker.
      const at = Math.floor(drive.far / JOINT);
      if (at !== joint && runs) {
        for (const later of [0, 2.7 / drive.speed]) hit("joint", now + later, 0.2 + 0.12 * fast);
      }
      joint = at;
      goOn(siren.gain, !drives ? 0 : drive.hot > 0 ? 0.075 : drive.over ? 0.03 : 0, 0.2);
      for (const t of told) {
        if (t.what === "pass") {
          // Closer is louder, faster is shorter, and a truck is deep and long.
          const big = { car: 1, van: 1.25, truck: 1.8 }[t.kind];
          const long = Math.max(0.16, Math.min(0.5, 14 / t.closing)) * big;
          const near = Math.max(0, 1 - t.room / 4);
          const loud = (0.16 + 1.1 * near * near) * big ** 0.5;
          whoosh(now, t.side, (1300 + 900 * near) / big, 240 / big, long, loud);
          past(now, t.side, "sawtooth", 118 / big, long * 1.3, 0.03 + 0.1 * near);
        } else if (t.what === "near") {
          roar = Math.min(1.2, roar + 0.35 + 0.2 * t.grade);
          const step = LADDER[Math.min(LADDER.length - 1, t.chain - 1)] as number;
          for (const [k, up] of [0, 7, 12].slice(0, t.grade).entries()) {
            bell(now + k * 0.055, 523 * 2 ** ((step + up) / 12), 0.13);
          }
          if (t.grade > 1) {
            for (const hz of [392, 494])
              past(now + 0.03, t.side, "square", hz, 0.42, 0.035 * t.grade);
          }
        } else if (t.what === "scrape") {
          for (const [k, pitch] of [1, 1.15, 0.9].entries())
            hit("scrape", now + k * 0.06, 0.8, pitch, t.side);
          whoosh(now, t.side, 3800, 1700, 0.42, 0.9);
        } else if (t.what === "free") {
          // The police gave up.
          for (const [k, hz] of [392, 523].entries()) bell(now + k * 0.1, hz, 0.1);
        } else {
          hit("crash", now, 1.7, t.why === "crash" ? 0.8 : 1.1);
          hit("crash", now + 0.05, 0.9, 1.45, t.why === "crash" ? 0.3 : -0.3);
          whoosh(now, 0, 1100, 90, 0.8, 2.4);
          // It comes down once more, and the glass after that.
          hit("crash", now + 0.75, 0.75, 1.2);
          for (let k = 0; k < 9; k++)
            hit(
              "glass",
              now + 0.07 + k * 0.055 + (k % 3) * 0.02,
              0.3 - k * 0.022,
              0.8 + ((k * 7) % 5) * 0.13,
              ((k % 3) - 1) * 0.6,
            );
          whoosh(now + 0.8, 0, 1300, 700, 0.6, 0.12);
        }
      }
    },
    tune(name: Tune) {
      const now = ctx.currentTime;
      const { notes, apart, loud } = TUNES[name];
      for (const [k, hz] of notes.entries()) bell(now + k * apart, hz, loud);
    },
    hush() {
      for (const gain of [motor, wind, siren]) goOn(gain.gain, 0, 0.05);
    },
  };
}
/** The same sounds on any context, to listen to them without a page. */
export const roadSoundOn = build;

export function createRoadSound(
  options: { volume?: number; makeContext?: () => AudioContext } = {},
): RoadSound {
  const { volume = 0.8, makeContext = () => new AudioContext() } = options;
  let desk: (ReturnType<typeof build> & { ctx: AudioContext }) | null = null;
  let [on, dead] = [true, false];
  const attempt = <T>(run: () => T): T | undefined => {
    try {
      const result = run();
      if (result instanceof Promise) result.catch(() => {});
      return result;
    } catch {
      return undefined;
    }
  };
  return {
    tap() {
      if (dead || !on) return;
      desk ??=
        attempt(() => {
          const ctx = makeContext();
          return { ...build(ctx, volume), ctx };
        }) ?? null;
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
    play(drive, told, drives) {
      // On a clock that stands still, all of it would come at once later.
      if (on && desk?.ctx.state === "running") attempt(() => desk?.play(drive, told, drives));
    },
    tune(name) {
      if (on && desk?.ctx.state === "running") attempt(() => desk?.tune(name));
    },
    hush() {
      attempt(() => desk?.hush());
    },
    dispose() {
      dead = true;
      const ctx = desk?.ctx;
      desk = null;
      if (ctx) attempt(() => ctx.close());
    },
  };
}
