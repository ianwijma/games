/**
 * The one place that has the loudspeaker: it keeps the audio context alive, has the sounds made, and plays them. Whatever goes
 * wrong in here is a silence, never a broken game. What there is to hear is up to `ears.ts` and `radio.ts`.
 */
import type { Baked } from "./baker";
import { AT_A_GAME, NAMES, type SoundName, soundOf } from "./bank";
import { RATE } from "./dsp";

/** How something sounds from where they are. */
export interface Hear {
  /** From 0 to 1, times how loud the sound itself is. */
  loud?: number;
  /** From -1, all the way left, to 1. */
  side?: number;
  /** Nothing above so many hertz: it is far away, or behind a wall. */
  dull?: number;
  /** How much faster, and higher, than it was made. */
  rate?: number;
}
export interface Keeps extends Hear {
  name: SoundName;
}
/** What there is of a loudspeaker for who only says what there is to hear. A test has one of its own. */
export interface Speaker {
  play(name: SoundName, how?: Hear): void;
  /** Everything that goes on and on now, by a name of its own. What is not in it any more fades out. */
  keep(all: ReadonlyMap<string, Keeps>): void;
}

/** At most so many at once, and seconds before the same one may begin again: two at the same moment are only loud. */
const [MOST, AGAIN] = [30, 0.028];
/** Seconds that something that goes on takes to get louder or softer, to begin and to end. */
const [GLIDES, COMES, GOES] = [0.09, 0.06, 0.12];
/** A resume that did not help so many milliseconds after a touch: the browser needs a new context. */
const HOPELESS = 500;
/** Hertz above which nobody hears that something is missing. */
const OPEN = 15000;
/** How loud the radio is, compared with everything else. */
const RADIO = 0.5;

interface Shot {
  source: AudioBufferSourceNode;
  gain: GainNode;
  loud: number;
  ends: number;
}
interface Hum {
  name: SoundName;
  source: AudioBufferSourceNode;
  gain: GainNode;
  low: BiquadFilterNode;
  pan: StereoPannerNode;
}
interface Desk {
  ctx: AudioContext;
  /** Everything goes through this one, then through what keeps it from getting too loud. */
  all: GainNode;
  /** The radio, and what is left of it outside of the car it is in. */
  radio: GainNode;
  speaker: BiquadFilterNode;
}

const attempt = (what: () => unknown) => {
  try {
    const done = what();
    if (done instanceof Promise) done.catch(() => {});
  } catch {
    // No sound here. The screen says it all too.
  }
};
const between = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Mixer implements Speaker {
  private desk: Desk | null = null;
  private readonly clips = new Map<SoundName, AudioBuffer>();
  private worker: Pick<Worker, "postMessage" | "terminate"> | null = null;
  private readonly shots: Shot[] = [];
  private readonly last = new Map<SoundName, number>();
  private readonly hums = new Map<string, Hum>();
  /** How loud they want it, from 0 to 1, and whether they want to hear anything now. */
  private volumes = { all: 1, radio: 1 };
  private on = true;
  private tried: number | null = null;

  /** When this is not null there is sound, and this is its own clock in seconds. */
  get now(): number | null {
    const { desk } = this;
    return desk && this.on && desk.ctx.state === "running" ? desk.ctx.currentTime : null;
  }
  /** Which sounds are there already. */
  has(name: SoundName): boolean {
    return this.clips.has(name);
  }

  /** A browser only makes sound after somebody touched the page. Every touch may ask again. */
  wake() {
    if (!this.on) return;
    attempt(() => {
      if (!this.desk) this.begin();
      const { ctx } = this.desk as Desk;
      if (ctx.state === "running") {
        this.tried = null;
        return;
      }
      const at = performance.now();
      if (this.tried !== null && at - this.tried > HOPELESS) {
        // An iPhone that was called sometimes never gives the old one back.
        this.end();
        this.begin();
      }
      this.tried ??= at;
      attempt(() => this.desk?.ctx.resume());
    });
  }
  private begin() {
    const ctx = new AudioContext();
    // A silent switch on the side of an iPhone counts for a game too.
    attempt(() => {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "ambient";
    });
    const [all, radio] = [ctx.createGain(), ctx.createGain()];
    const limit = ctx.createDynamicsCompressor();
    [limit.threshold.value, limit.ratio.value] = [-9, 14];
    [limit.attack.value, limit.release.value] = [0.002, 0.16];
    all.connect(limit).connect(ctx.destination);
    const speaker = ctx.createBiquadFilter();
    [speaker.type, speaker.frequency.value] = ["lowpass", 20000];
    radio.connect(speaker).connect(all);
    all.gain.value = this.volumes.all;
    radio.gain.value = 0;
    this.desk = { ctx, all, radio, speaker };
    // Everything that is short, before anybody needs it. What goes on for seconds waits until somebody hears it.
    for (const name of NAMES) if (!soundOf(name).round && !AT_A_GAME.has(name)) this.ask(name);
    if (this.playing) this.ready();
  }
  private playing = false;
  /** Somebody sits down at a game: what that sounds like has to be there before the first ball rolls. */
  ready() {
    this.playing = true;
    if (this.desk) for (const name of AT_A_GAME) this.ask(name);
  }
  private end() {
    const { desk } = this;
    this.hums.clear();
    this.shots.length = 0;
    this.last.clear();
    this.desk = null;
    if (desk) attempt(() => desk.ctx.close());
  }

  /** What still has to be made, and what is made now. `soon`: somebody would hear it now, so it goes before the rest. */
  private readonly queue: SoundName[] = [];
  private busy: SoundName | null = null;
  private ask(name: SoundName, soon = false) {
    if (this.clips.has(name) || this.busy === name) return;
    const at = this.queue.indexOf(name);
    if (at >= 0 && !soon) return;
    if (at >= 0) this.queue.splice(at, 1);
    if (soon) this.queue.unshift(name);
    else this.queue.push(name);
    this.bakes();
  }
  /** One at a time, in a worker. Where there is none the page does it, with a break after every one. */
  private bakes() {
    const next = this.busy === null ? this.queue.shift() : undefined;
    if (next === undefined) return;
    this.busy = next;
    try {
      this.worker ??= this.hire();
      this.worker.postMessage(next);
    } catch {
      setTimeout(() => this.got({ name: next, data: soundOf(next).make() }), 30);
    }
  }
  private hire(): Worker {
    const w = new Worker(new URL("./baker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data }: MessageEvent<Baked>) => this.got(data);
    // It did not load: whatever it had to do now the page does itself from here on.
    w.onerror = () => {
      const { busy } = this;
      this.worker = NOBODY;
      this.busy = null;
      if (busy) this.ask(busy, true);
    };
    return w;
  }
  private got({ name, data }: Baked) {
    this.busy = null;
    this.bakes();
    attempt(() => {
      const { desk } = this;
      if (!desk) return;
      const clip = desk.ctx.createBuffer(1, data.length, RATE);
      clip.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
      this.clips.set(name, clip);
    });
  }
  /** The sound itself, or null when it is not there yet: a shot that comes late is worse than none. */
  private clip(name: SoundName): AudioBuffer | null {
    const clip = this.clips.get(name);
    if (clip) return clip;
    this.ask(name, true);
    return null;
  }

  /** How loud they want everything, and the radio, from 0 to 1. */
  set(all: number, radio: number) {
    this.volumes = { all, radio };
    const { desk } = this;
    if (desk) attempt(() => desk.all.gain.setTargetAtTime(all, desk.ctx.currentTime, 0.03));
  }
  /** Nobody wants a siren out of a tab they do not look at. */
  turn(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    const { desk } = this;
    if (!desk) return;
    if (on) attempt(() => desk.ctx.resume());
    else {
      this.keep(new Map());
      attempt(() => desk.ctx.suspend());
    }
  }

  play(name: SoundName, { loud = 1, side = 0, dull = OPEN, rate = 1 }: Hear = {}) {
    const { desk, now } = this;
    if (!desk || now === null) return;
    const much = loud * soundOf(name).loud;
    if (!(much > 0.004)) return;
    if (now - (this.last.get(name) ?? -9) < AGAIN) return;
    const clip = this.clip(name);
    if (!clip) return;
    attempt(() => {
      const { ctx } = desk;
      this.makeRoom(now, much);
      if (this.shots.length >= MOST) return;
      this.last.set(name, now);
      const [source, gain, pan] = [
        ctx.createBufferSource(),
        ctx.createGain(),
        ctx.createStereoPanner(),
      ];
      source.buffer = clip;
      source.playbackRate.value = rate;
      gain.gain.value = much;
      pan.pan.value = between(side, -1, 1);
      if (dull < OPEN) {
        const low = ctx.createBiquadFilter();
        low.type = "lowpass";
        low.frequency.value = Math.max(120, dull);
        source.connect(low).connect(gain);
      } else source.connect(gain);
      gain.connect(pan).connect(desk.all);
      source.start();
      const shot = { source, gain, loud: much, ends: now + clip.duration / rate };
      this.shots.push(shot);
      source.onended = () => {
        const k = this.shots.indexOf(shot);
        if (k >= 0) this.shots.splice(k, 1);
        pan.disconnect();
      };
    });
  }
  /** Only to hear what it sounds like. What goes on and on stops after two seconds, and it waits until the sound is made. */
  try(name: SoundName, times = 0) {
    const { desk, now } = this;
    if (!desk || now === null) return;
    const clip = this.clip(name);
    if (!clip) {
      if (times < 20) setTimeout(() => this.try(name, times + 1), 100);
      return;
    }
    if (!soundOf(name).round) return this.play(name);
    attempt(() => {
      const hum = this.start(desk, name, name);
      hum?.gain.gain.setTargetAtTime(soundOf(name).loud, now, COMES);
      hum?.gain.gain.setTargetAtTime(0, now + 2, GOES);
      hum?.source.stop(now + 3);
      hum?.low.frequency.setValueAtTime(OPEN, now);
    });
  }
  /** When everything is taken, the softest one makes place. */
  private makeRoom(now: number, much: number) {
    const { shots } = this;
    if (shots.length < MOST) return;
    const left = shots.findIndex((s) => s.ends < now);
    let k = left;
    if (k < 0) {
      k = shots.reduce((best, s, i) => (s.loud < (shots[best] as Shot).loud ? i : best), 0);
      if ((shots[k] as Shot).loud > much) return;
    }
    const [gone] = shots.splice(k, 1);
    gone?.gain.gain.setTargetAtTime(0, now, 0.008);
    attempt(() => gone?.source.stop(now + 0.05));
  }

  keep(all: ReadonlyMap<string, Keeps>) {
    const { desk, now, hums } = this;
    if (!desk) return;
    for (const [id, hum] of hums) {
      if (all.get(id)?.name === hum.name && now !== null) continue;
      hums.delete(id);
      attempt(() => {
        const at = desk.ctx.currentTime;
        hum.gain.gain.setTargetAtTime(0, at, GOES);
        hum.source.stop(at + GOES * 6);
        hum.source.onended = () => hum.pan.disconnect();
      });
    }
    if (now === null) return;
    for (const [id, k] of all) {
      const loud = (k.loud ?? 1) * soundOf(k.name).loud;
      let hum = hums.get(id);
      const fresh = !hum;
      if (!hum) {
        if (loud < 0.003) continue;
        const made = this.start(desk, k.name, id);
        if (!made) continue;
        hum = made;
        hums.set(id, hum);
      }
      const { gain, low, pan, source } = hum;
      const [dull, side] = [between(k.dull ?? OPEN, 90, OPEN), between(k.side ?? 0, -1, 1)];
      attempt(() => {
        gain.gain.setTargetAtTime(loud, now, fresh ? COMES : GLIDES);
        if (fresh) {
          [low.frequency.value, pan.pan.value] = [dull, side];
          source.playbackRate.value = k.rate ?? 1;
          return;
        }
        low.frequency.setTargetAtTime(dull, now, GLIDES);
        pan.pan.setTargetAtTime(side, now, GLIDES);
        source.playbackRate.setTargetAtTime(k.rate ?? 1, now, 0.05);
      });
    }
  }
  private start({ ctx, all }: Desk, name: SoundName, id: string): Hum | null {
    const clip = this.clip(name);
    if (!clip) return null;
    const [source, low] = [ctx.createBufferSource(), ctx.createBiquadFilter()];
    const [gain, pan] = [ctx.createGain(), ctx.createStereoPanner()];
    [source.buffer, source.loop, low.type, gain.gain.value] = [clip, true, "lowpass", 0];
    source.connect(low).connect(gain).connect(pan).connect(all);
    // Two of the same never begin at the same spot, or they would be one loud one.
    let spot = 7;
    for (const c of id) spot = (spot * 31 + c.charCodeAt(0)) % 997;
    source.start(0, (spot / 997) * clip.duration);
    return { name, source, gain, low, pan };
  }

  // --- The radio ---

  /** How loud the radio is now, from 0 to 1. */
  tune(loud: number, dull: number) {
    const { desk, now, volumes } = this;
    if (!desk || now === null) return;
    attempt(() => {
      desk.radio.gain.setTargetAtTime(loud * volumes.radio * RADIO, now, 0.12);
      desk.speaker.frequency.setTargetAtTime(dull, now, 0.12);
    });
  }
  /** One note of it, at a moment on the clock of the sound. Gives back how to call it off. */
  note(
    name: SoundName,
    at: number,
    lasts: number,
    { loud = 1, side = 0, rate = 1 }: Hear,
  ): (() => void) | null {
    const { desk } = this;
    const clip = desk && this.clip(name);
    if (!desk || !clip) return null;
    const { ctx } = desk;
    const [source, gain, pan] = [
      ctx.createBufferSource(),
      ctx.createGain(),
      ctx.createStereoPanner(),
    ];
    source.buffer = clip;
    source.playbackRate.value = rate;
    pan.pan.value = side;
    gain.gain.setValueAtTime(loud, at);
    gain.gain.setTargetAtTime(0, at + lasts, 0.018);
    source.connect(gain).connect(pan).connect(desk.radio);
    source.start(at);
    source.stop(at + lasts + 0.12);
    source.onended = () => pan.disconnect();
    return () => attempt(() => source.stop());
  }

  /** They left the game. */
  close() {
    this.end();
    this.worker?.terminate();
    // What is made already stays: they can come back.
    [this.worker, this.busy, this.queue.length] = [null, null, 0];
  }
}
/** In the place of a worker that did not load. */
const NOBODY = {
  postMessage: () => {
    throw new Error("no worker");
  },
  terminate: () => {},
};

/** The one of this page. */
export const mixer = new Mixer();
