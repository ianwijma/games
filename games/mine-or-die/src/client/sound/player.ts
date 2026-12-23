/**
 * The audio context's whole life, and the only file that owns one: made at a tap, resumed, replaced
 * when a resume did not help, cut off when the page is hidden. On top of it the one-shot effects,
 * the machine loops and the music. Every use is guarded: a sound that fails is a silence, never a
 * broken board. Nothing is started while the context is not "running", because its clock stands still
 * then and all of it would sound at once later.
 */
import { SOUND } from "../../tuning";
import { arrange, type Block, type Phase, phaseAt } from "./arrange";
import {
  EFFECT_NAMES,
  EFFECTS,
  type EffectName,
  LEVELS,
  LOOP_NAMES,
  LOOPS,
  type LoopName,
} from "./effects";
import { playTune, type TunePlayer } from "./music";
import { bake, type Layer, type MakeOffline, noiseOf } from "./synth";
import { TUNES, type TuneName } from "./tunes";

export interface LoopVoice {
  /** The machine it belongs to: the same id is the same voice from frame to frame. */
  id: string;
  loop: LoopName;
  volume: number;
  pan: number;
  /** Where in the loop it starts and how far its pitch is off, so two never beat. */
  seed: number;
}

export interface MusicWish {
  day: number;
  dayMinutes: number;
  /** The day clock. */
  seconds: number;
  /** The speed of the day clock: 1 is real time. */
  rate: number;
}

export interface SoundPlayer {
  /** From a tap or key: make, resume or replace the context. */
  tap(): void;
  /** The shared switch. */
  setOn(on: boolean): void;
  setHidden(hidden: boolean): void;
  play(name: EffectName, volume: number, pan: number, own: boolean): void;
  /** The whole wanted set; the player fades to it. */
  loops(wanted: readonly LoopVoice[]): void;
  /** Null: fade out and stop. Cheap to call every frame. */
  music(wish: MusicWish | null): void;
  destroy(): void;
}

export interface PlayerOptions {
  /** For tests: makes the context. Default: `new AudioContext()`. */
  makeContext?: () => AudioContext;
  /** For tests: makes the offline context a patch is baked on. */
  makeOffline?: MakeOffline;
  /** Milliseconds, for the rule of two taps. */
  clock?: () => number;
  /** For tests: runs `fn` after `ms`, and returns how to call it off. Default: a timer. */
  later?: (fn: () => void, ms: number) => () => void;
}

/** Seconds of notes handed to the context ahead of time. */
const LOOKAHEAD = 1;
/** Seconds a machine loop takes to fade in or out. */
const LOOP_FADE = 0.3;
/** Seconds a change of a loop's volume takes. */
const LOOP_RAMP = 0.2;
/** A music wish older than this is not guessed forward when the context runs again, milliseconds. */
const STALE_WISH_MS = 1000;

/** The least spread between two taps that tells a resume did not help, milliseconds. */
const TAP_GAP = 500;
/** Seconds a place sound is cut over when an own sound needs its voice. */
const STEAL_FADE = 0.01;
/** Others' and place sounds at most, of the effect voices. */
const OTHER_VOICES = 6;
/** A step of the day clock beyond this many seconds is a jump. */
const JUMP = 4;
/** How far a loop's pitch may be off, as a part. */
const PITCH_SPREAD = 0.03;
const RETRY_MS = 2000;

interface Chain {
  ctx: AudioContext;
  limiter: DynamicsCompressorNode;
  effects: GainNode;
  music: GainNode;
}

/** One effect that sounds. */
interface Shot {
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: StereoPannerNode | null;
  own: boolean;
  level: number;
}

/** One machine that sounds. */
interface Hum {
  loop: LoopName;
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: StereoPannerNode | null;
  pan: number;
  /** The straight line of the gain, to know where it is without asking the browser. */
  from: number;
  to: number;
  t0: number;
  t1: number;
}

interface Run {
  tune: TuneName;
  day: number;
  dayMinutes: number;
  /** The phase's span on the day clock. */
  start: number;
  end: number;
  player: TunePlayer;
  /** Context time of the last call. */
  calledAt: number;
}

/** A number from 0 to 1 that depends only on the seed and the salt. */
function unit(seed: number, salt: number): number {
  let h = Math.imul((seed | 0) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function release(...nodes: (AudioNode | null)[]): void {
  for (const node of nodes) {
    try {
      node?.disconnect();
    } catch {
      // already gone
    }
  }
}

function attempt(fn: () => unknown): void {
  try {
    const result = fn();
    if (result instanceof Promise) result.catch(() => {});
  } catch {
    // no sound, never a broken board
  }
}

const hasBeenActive = (): boolean =>
  typeof navigator !== "undefined" &&
  (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
    ?.hasBeenActive === true;

export function createSoundPlayer(options: PlayerOptions = {}): SoundPlayer {
  const makeContext = options.makeContext ?? (() => new AudioContext());
  const makeOffline: MakeOffline =
    options.makeOffline ?? ((length, rate) => new OfflineAudioContext(1, length, rate));
  const clock = options.clock ?? (() => performance.now());
  const later =
    options.later ??
    ((fn, ms) => {
      const timer = setTimeout(fn, ms);
      return () => clearTimeout(timer);
    });

  /** The music is fading to nothing before the context is put away: calls the putting away off. */
  let quiet: (() => void) | null = null;
  /** The straight line of the music bus, to know where it is without asking the browser. */
  let master = { from: 0, to: 0, t0: 0, t1: 0 };
  let on = true;
  let hidden = false;
  let dead = false;
  let chain: Chain | null = null;
  /** The noise and the baked buffers outlive a context: a next one of the same sample rate reuses them. */
  let noise: AudioBuffer | null = null;
  let bakedRate = 0;
  let bakeToken = 0;
  const baked = new Map<EffectName | LoopName, AudioBuffer>();

  /** When a resume was first tried at a tap, and where the clock stood at the last check. */
  let tried: number | null = null;
  let seen: { at: number; time: number } | null = null;

  const shots: Shot[] = [];
  let others = 0;
  const hums = new Map<string, Hum>();
  const leaving = new Set<Hum>();
  let wanted: readonly LoopVoice[] = [];

  let wish: MusicWish | null = null;
  let wishAt = 0;
  let run: Run | null = null;
  let lastSeconds: number | null = null;
  let retryAt = 0;
  const fading: { player: TunePlayer; end: number }[] = [];
  const blocksOf = new Map<string, Block[]>();

  const active = (): boolean =>
    !dead && on && !hidden && chain !== null && chain.ctx.state === "running";

  // -- the context -----------------------------------------------------------------------------

  function connectBuses(c: Chain): void {
    c.effects = c.ctx.createGain();
    c.effects.connect(c.limiter);
    c.music = c.ctx.createGain();
    c.music.gain.value = SOUND.musicVolume;
    master = { from: SOUND.musicVolume, to: SOUND.musicVolume, t0: 0, t1: 0 };
    c.music.connect(c.limiter);
  }

  /** A straight line from where the music bus is now to `to`, over the short fade. */
  function rampMusic(c: Chain, to: number, now: number): void {
    const { from, t0, t1 } = master;
    const part = now >= t1 ? 1 : Math.max(0, (now - t0) / (t1 - t0));
    const level = from + (master.to - from) * part;
    c.music.gain.cancelScheduledValues(now);
    c.music.gain.setValueAtTime(level, now);
    c.music.gain.linearRampToValueAtTime(to, now + SOUND.musicQuietSeconds);
    master = { from: level, to, t0: now, t1: now + SOUND.musicQuietSeconds };
  }

  function make(): void {
    const ctx = makeContext();
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = "ambient";
    } catch {
      // not everywhere
    }
    try {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 12;
      limiter.connect(ctx.destination);
      const made = { ctx, limiter } as Chain;
      connectBuses(made);
      if (!noise || noise.sampleRate !== ctx.sampleRate) noise = noiseOf(ctx);
      if (bakedRate !== ctx.sampleRate) {
        baked.clear();
        bakedRate = ctx.sampleRate;
      }
      ctx.addEventListener("statechange", () => {
        if (chain?.ctx !== ctx) return;
        // A suspend that landed late, after we wanted sound again: ask once more.
        if (ctx.state === "suspended" && !dead && on && !hidden) attempt(() => ctx.resume());
        if (ctx.state !== "running") return;
        tried = null;
        seen = { at: clock(), time: ctx.currentTime };
        attempt(revive);
      });
      chain = made;
    } catch (error) {
      attempt(() => ctx.close());
      throw error;
    }
    tried = ctx.state === "running" ? null : clock();
    seen = { at: clock(), time: ctx.currentTime };
    if (ctx.state !== "running") attempt(() => ctx.resume());
    startBaking();
    if (ctx.state === "running") attempt(revive);
  }

  /** Stops the effects and the machines at once. */
  function stopVoices(): void {
    for (const shot of shots) attempt(() => shot.source.stop());
    shots.length = 0;
    others = 0;
    for (const hum of hums.values()) attempt(() => hum.source.stop());
    hums.clear();
    for (const hum of leaving) attempt(() => hum.source.stop());
    leaving.clear();
  }

  /** Stops everything that sounds and lets go of the buses; the context itself stays. */
  function teardown(): void {
    quiet?.();
    quiet = null;
    const c = chain;
    if (!c) return;
    stopVoices();
    dropMusic();
    release(c.effects, c.music);
  }

  const musicSounds = (c: Chain): boolean =>
    c.ctx.state === "running" && (run !== null || fading.length > 0);

  /** Fades all the music out, however far its own fades are, and then runs `then`. */
  function hush(c: Chain, then: () => void): void {
    const now = c.ctx.currentTime;
    const seconds = SOUND.musicQuietSeconds;
    stopVoices();
    attempt(() => run?.player.schedule(now, now + seconds));
    rampMusic(c, 0, now);
    quiet = later(() => {
      quiet = null;
      attempt(then);
    }, seconds * 1000);
  }

  /** Wanted again before the fade was over: the music comes back up from where it is. */
  function unhush(c: Chain): void {
    if (!quiet) return;
    quiet();
    quiet = null;
    rampMusic(c, SOUND.musicVolume, c.ctx.currentTime);
    syncLoops();
  }

  /** Off or hidden: the effects stop at once, the music fades, then the context rests. */
  function rest(c: Chain): void {
    if (quiet) return;
    const away = (): void => {
      cut();
      suspend(c);
    };
    if (musicSounds(c)) hush(c, away);
    else away();
  }

  /** Cuts it all off at once and starts the buses again. */
  function cut(): void {
    teardown();
    if (chain) connectBuses(chain);
  }

  /** The context is running (again): music and loops start clean, never in the middle of a note. */
  function revive(): void {
    if (!active()) return;
    cut();
    if (wish && clock() - wishAt > STALE_WISH_MS) {
      // Long ago: a guess would be wrong. The next frame brings the facts and starts it.
      wish = null;
      wanted = [];
      return;
    }
    syncLoops();
    if (wish) {
      const passed = ((clock() - wishAt) / 1000) * wish.rate;
      applyMusic({ ...wish, seconds: wish.seconds + Math.max(0, passed) });
    }
  }

  function suspend(c: Chain): void {
    attempt(() => c.ctx.suspend());
  }

  /**
   * Back from hidden or off. `suspend()` is asynchronous: the state may still read "running" with a
   * suspend on its way, so always resume. When it is running now, start at once; else the
   * `statechange` does.
   */
  function wake(c: Chain): void {
    const fading = quiet !== null;
    if (fading) unhush(c);
    // Also during the fade: iOS may have interrupted the audio before the timer ran.
    attempt(() => c.ctx.resume());
    if (!fading && c.ctx.state === "running") revive();
  }

  function replace(): void {
    const old = chain;
    if (!old) return;
    bakeToken++;
    teardown();
    chain = null;
    attempt(() => old.ctx.close());
    make();
  }

  // -- baking ----------------------------------------------------------------------------------

  /** One after another, the effects first and the loops last, so the first sounds come early. */
  function startBaking(): void {
    const token = ++bakeToken;
    const sound = noise;
    if (!sound) return;
    const jobs: { name: EffectName | LoopName; layers: readonly Layer[]; loop?: number }[] = [
      ...EFFECT_NAMES.map((name) => ({ name, layers: EFFECTS[name] as readonly Layer[] })),
      ...LOOP_NAMES.map((name) => ({
        name,
        layers: LOOPS[name].layers as readonly Layer[],
        loop: LOOPS[name].length,
      })),
    ];
    void (async () => {
      for (const job of jobs) {
        if (token !== bakeToken || dead) return;
        if (baked.has(job.name)) continue;
        try {
          const buffer = await bake(job.layers, sound, makeOffline, job.loop);
          if (sound.sampleRate !== bakedRate) return;
          baked.set(job.name, buffer);
        } catch {
          continue;
        }
        if (token === bakeToken && job.loop !== undefined) attempt(syncLoops);
      }
    })();
  }

  // -- effects ---------------------------------------------------------------------------------

  function drop(shot: Shot): boolean {
    const i = shots.indexOf(shot);
    if (i < 0) return false;
    shots.splice(i, 1);
    if (!shot.own) others--;
    return true;
  }

  /** An own sound needs a voice: the oldest place sound goes, or else the oldest. */
  function steal(now: number): void {
    const shot = shots.find((s) => !s.own) ?? shots[0];
    if (!shot) return;
    drop(shot);
    shot.gain.gain.cancelScheduledValues(now);
    shot.gain.gain.setValueAtTime(shot.level, now);
    shot.gain.gain.linearRampToValueAtTime(0, now + STEAL_FADE);
    attempt(() => shot.source.stop(now + STEAL_FADE + 0.002));
  }

  function play(name: EffectName, volume: number, pan: number, own: boolean): void {
    const c = chain;
    if (!c || !active()) return;
    const buffer = baked.get(name);
    if (!buffer) return;
    const level = SOUND.effectVolume * LEVELS[name] * volume;
    if (!(level > 0)) return;
    const now = c.ctx.currentTime;
    if (own) {
      if (shots.length >= SOUND.maxEffectVoices) steal(now);
    } else if (shots.length >= SOUND.maxEffectVoices || others >= OTHER_VOICES) {
      return;
    }
    const source = c.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = c.ctx.createGain();
    gain.gain.value = level;
    const panner =
      typeof c.ctx.createStereoPanner === "function" ? c.ctx.createStereoPanner() : null;
    source.connect(gain);
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(panner);
      panner.connect(c.effects);
    } else {
      gain.connect(c.effects);
    }
    const shot: Shot = { source, gain, panner, own, level };
    shots.push(shot);
    if (!own) others++;
    source.onended = () => {
      drop(shot);
      release(source, gain, panner);
    };
    source.start();
  }

  // -- loops -----------------------------------------------------------------------------------

  const levelOf = (hum: Hum, now: number): number => {
    if (now >= hum.t1) return hum.to;
    if (now <= hum.t0) return hum.from;
    return hum.from + ((hum.to - hum.from) * (now - hum.t0)) / (hum.t1 - hum.t0);
  };

  /** A straight line from where the gain is now to `to`. */
  function ramp(hum: Hum, to: number, now: number, seconds: number): void {
    const from = levelOf(hum, now);
    const param = hum.gain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(from, now);
    param.linearRampToValueAtTime(to, now + seconds);
    hum.from = from;
    hum.to = to;
    hum.t0 = now;
    hum.t1 = now + seconds;
  }

  function startHum(c: Chain, voice: LoopVoice, buffer: AudioBuffer, now: number): Hum {
    const source = c.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = 1 + (unit(voice.seed, 1) * 2 - 1) * PITCH_SPREAD;
    const gain = c.ctx.createGain();
    const level = SOUND.effectVolume * LEVELS[voice.loop] * voice.volume;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + LOOP_FADE);
    const panner =
      typeof c.ctx.createStereoPanner === "function" ? c.ctx.createStereoPanner() : null;
    source.connect(gain);
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, voice.pan));
      gain.connect(panner);
      panner.connect(c.effects);
    } else {
      gain.connect(c.effects);
    }
    const hum: Hum = {
      loop: voice.loop,
      source,
      gain,
      panner,
      pan: voice.pan,
      from: 0,
      to: level,
      t0: now,
      t1: now + LOOP_FADE,
    };
    source.onended = () => {
      leaving.delete(hum);
      release(source, gain, panner);
    };
    source.start(0, unit(voice.seed, 2) * LOOPS[voice.loop].length);
    return hum;
  }

  function endHum(hum: Hum, now: number): void {
    ramp(hum, 0, now, LOOP_FADE);
    leaving.add(hum);
    attempt(() => hum.source.stop(now + LOOP_FADE + 0.02));
  }

  function syncLoops(): void {
    const c = chain;
    if (!c || !active()) return;
    const now = c.ctx.currentTime;
    if (hums.size > 0) {
      const ids = new Set<string>();
      for (const voice of wanted) ids.add(voice.id);
      for (const [id, hum] of hums) {
        if (ids.has(id)) continue;
        hums.delete(id);
        endHum(hum, now);
      }
    }
    for (const voice of wanted) {
      let hum = hums.get(voice.id);
      if (hum && hum.loop !== voice.loop) {
        hums.delete(voice.id);
        endHum(hum, now);
        hum = undefined;
      }
      if (!hum) {
        const buffer = baked.get(voice.loop);
        if (buffer) hums.set(voice.id, startHum(c, voice, buffer, now));
        continue;
      }
      const level = SOUND.effectVolume * LEVELS[voice.loop] * voice.volume;
      if (Math.abs(level - hum.to) > 0.002) ramp(hum, level, now, LOOP_RAMP);
      if (hum.panner && Math.abs(voice.pan - hum.pan) > 0.02) {
        hum.pan = voice.pan;
        hum.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, voice.pan)), now, LOOP_RAMP / 3);
      }
    }
  }

  // -- music -----------------------------------------------------------------------------------

  function dropMusic(): void {
    if (run) attempt(() => run?.player.dispose());
    run = null;
    for (const f of fading) attempt(() => f.player.dispose());
    fading.length = 0;
    lastSeconds = null;
  }

  /** Fades the tune out and lets it go once the fade is over; a later call does the letting go. */
  function leaveRun(now: number, fade: number): void {
    if (!run) return;
    const player = run.player;
    run = null;
    player.stop(now, fade);
    fading.push({ player, end: now + fade + 0.05 });
  }

  function sweep(now: number): void {
    for (let i = fading.length - 1; i >= 0; i--) {
      const f = fading[i];
      if (f && f.end <= now) {
        attempt(() => f.player.dispose());
        fading.splice(i, 1);
      }
    }
  }

  /** The blocks of one tune on one day: worked out once, not each frame. */
  function blocksFor(phase: Phase, day: number, dayMinutes: number): Block[] {
    const key = `${phase.tune}/${day}/${dayMinutes}`;
    let blocks = blocksOf.get(key);
    if (!blocks) {
      if (blocksOf.size >= 6) blocksOf.clear();
      blocks = arrange(phase.tune, day, phase.end - phase.start + 60);
      blocksOf.set(key, blocks);
    }
    return blocks;
  }

  function startRun(c: Chain, w: MusicWish, phase: Phase, now: number, fade: number): void {
    if (!noise) return;
    const from = Math.max(0, w.seconds - phase.start);
    const player = playTune(
      c.ctx,
      c.music,
      noise,
      TUNES[phase.tune],
      blocksFor(phase, w.day, w.dayMinutes),
      now + 0.05,
      fade,
      from,
    );
    run = {
      tune: phase.tune,
      day: w.day,
      dayMinutes: w.dayMinutes,
      start: phase.start,
      end: phase.end,
      player,
      calledAt: now,
    };
  }

  function applyMusic(w: MusicWish | null): void {
    const c = chain;
    if (!c || !active()) return;
    const now = c.ctx.currentTime;
    if (fading.length > 0) sweep(now);
    if (!w) {
      leaveRun(now, SOUND.musicOutSeconds);
      lastSeconds = null;
      return;
    }
    if (clock() < retryAt) return;
    try {
      const before = lastSeconds;
      lastSeconds = w.seconds;
      if (!run) {
        startRun(c, w, phaseAt(w.dayMinutes, w.seconds), now, SOUND.musicInSeconds);
      } else {
        const jumped =
          run.day !== w.day ||
          run.dayMinutes !== w.dayMinutes ||
          (w.rate === 1 && before !== null && Math.abs(w.seconds - before) > JUMP);
        // A gap longer than the lookahead: what was due is late, and a late note is never played.
        const late = now - run.calledAt > LOOKAHEAD;
        if (jumped || late) {
          leaveRun(now, SOUND.musicAgainSeconds);
          startRun(c, w, phaseAt(w.dayMinutes, w.seconds), now, SOUND.musicAgainSeconds);
        } else if (w.seconds >= run.end || w.seconds < run.start) {
          const phase = phaseAt(w.dayMinutes, w.seconds);
          if (phase.tune !== run.tune) {
            leaveRun(now, SOUND.musicFadeSeconds);
            startRun(c, w, phase, now, SOUND.musicFadeSeconds);
          } else {
            run.start = phase.start;
            run.end = phase.end;
          }
        }
      }
      if (run) {
        run.player.schedule(now, now + LOOKAHEAD);
        run.calledAt = now;
      }
    } catch (error) {
      dropMusic();
      retryAt = clock() + RETRY_MS;
      throw error;
    }
  }

  // -- the player ------------------------------------------------------------------------------

  function tap(): void {
    if (dead || !on) return;
    const t = clock();
    if (!chain) {
      make();
      return;
    }
    const ctx = chain.ctx;
    if (ctx.state !== "running") {
      seen = null;
      if (tried !== null && t - tried > TAP_GAP) {
        replace();
        return;
      }
      if (tried === null) tried = t;
      attempt(() => ctx.resume());
      return;
    }
    tried = null;
    if (!seen) {
      seen = { at: t, time: ctx.currentTime };
    } else if (t - seen.at > TAP_GAP) {
      // Running, yet its clock stands still: it is dead.
      if (ctx.currentTime <= seen.time) {
        replace();
        return;
      }
      seen = { at: t, time: ctx.currentTime };
    }
  }

  function setOn(next: boolean): void {
    if (dead) return;
    on = next;
    const c = chain;
    if (!c) {
      if (next && !hidden && hasBeenActive()) make();
      return;
    }
    if (!next) {
      rest(c);
    } else if (!hidden) {
      wake(c);
    }
  }

  function setHidden(next: boolean): void {
    if (dead || next === hidden) return;
    hidden = next;
    const c = chain;
    if (!c) return;
    if (next) {
      rest(c);
    } else if (on) {
      wake(c);
    }
  }

  function destroy(): void {
    if (dead) return;
    const leave = active() && !quiet && chain !== null && musicSounds(chain);
    dead = true;
    bakeToken++;
    const close = (): void => {
      attempt(teardown);
      const c = chain;
      chain = null;
      if (c) attempt(() => c.ctx.close());
    };
    // Leaving the game: the music fades before the context goes.
    if (leave && chain) hush(chain, close);
    else close();
  }

  /** Every method may fail and says nothing: no sound, never a broken board. */
  const safe =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A): void => {
      try {
        fn(...args);
      } catch {
        // no sound
      }
    };

  return {
    tap: safe(tap),
    setOn: safe(setOn),
    setHidden: safe(setHidden),
    play: safe(play),
    loops: safe((next: readonly LoopVoice[]) => {
      wanted = next;
      syncLoops();
    }),
    music: safe((next: MusicWish | null) => {
      wish = next;
      wishAt = clock();
      applyMusic(next);
    }),
    destroy: safe(destroy),
  };
}
