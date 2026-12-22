/**
 * The page's clocks between late and uneven news. The owner tells its belt tick every 14 ticks and
 * the host tick with every snapshot; the pieces arrive up to 0, 100, 200 and 400 ms late. Over a long
 * quiet run the belts' drawn tick and the arms' and machines' clock must never go back, never stand
 * while the factory runs, never step more than a little past one frame's worth, and never run past
 * the host by more than `AHEAD_TICKS`. A pause (the factory stands while host ticks go on) holds
 * the arms' pose and the clocks run on together after it.
 */
import { describe, expect, it } from "vitest";
import { beltsOf, cacheView, createAreaCache } from "../area/guest";
import { mulberry32 } from "./beltfactory";
import { AHEAD_TICKS, BeltRuns, LAG_TICKS } from "./beltruns";
import {
  type ArmClock,
  armClock,
  factoryRate,
  HOST_AHEAD_TICKS,
  SmoothClock,
  STEP_MS,
} from "./clock";

const FRAME = 1000 / 60;
/** Ticks one frame is worth at rate 1. */
const NOMINAL = FRAME / STEP_MS;
const BEAT = 14;
const SNAPSHOT = 6;
const WARM = 5000;

interface Frame {
  t: number;
  running: boolean;
  /** The belts' drawn tick, the arms' clock, the host's belt tick and host tick now. */
  belt: number;
  arm: ArmClock;
  hostBelt: number;
  host: number;
}

/** A run of `ms` of the page's frames, the factory standing in `stand` (host ticks go on). */
function simulate(jitter: number, seed: number, ms: number, stand?: [number, number]): Frame[] {
  const rnd = mulberry32(seed);
  const cache = createAreaCache();
  const store = beltsOf(cache);
  store.stream = 1;
  const view = cacheView(cache, 1, { side: 128, orePlenty: "normal" });
  const belts = new BeltRuns();
  const hostClock = new SmoothClock(HOST_AHEAD_TICKS);
  let arm: ArmClock | null = null;
  const pending: { at: number; belt: number; host: number }[] = [];
  let lastAt = 0;
  let hostBelt = 0;
  let host = 0;
  let heardHost = -1;
  const frames: Frame[] = [];
  const sent = (v: number, w: number, every: number): boolean =>
    Math.floor(v / every) !== Math.floor(w / every);
  for (let t = 0; t <= ms; t += FRAME) {
    const running = !(stand && t >= stand[0] && t < stand[1]);
    const nextHost = host + NOMINAL;
    const nextBelt = running ? hostBelt + NOMINAL : hostBelt;
    const delay = () => {
      lastAt = Math.max(lastAt, t + rnd() * jitter);
      return lastAt;
    };
    if (sent(host, nextHost, SNAPSHOT))
      pending.push({ at: delay(), belt: -1, host: Math.floor(nextHost) });
    if (running && sent(hostBelt, nextBelt, BEAT))
      pending.push({ at: delay(), belt: Math.floor(nextBelt), host: -1 });
    host = nextHost;
    hostBelt = nextBelt;
    while (pending.length && (pending[0] as { at: number }).at <= t) {
      const p = pending.shift() as { belt: number; host: number };
      if (p.belt >= 0) store.latest = Math.max(store.latest, p.belt);
      if (p.host >= 0) heardHost = Math.max(heardHost, p.host);
    }
    const rate = factoryRate(running, false, undefined);
    belts.advance(t, cache, view, rate);
    if (heardHost >= 0) arm = armClock(arm, hostClock.step(t, 1, heardHost), rate);
    if (arm) frames.push({ t, running, belt: belts.drawnTick(), arm, hostBelt, host });
  }
  return frames;
}

const JITTERS = [0, 100, 200, 400];

describe.each(JITTERS)("belts and arms with news up to %i ms late", (jitter) => {
  const frames = simulate(jitter, 11 + jitter, 120_000).filter((f) => f.t > WARM);

  it("the drawn belt tick never goes back and never stands while the factory runs", () => {
    let still = 0;
    for (let i = 1; i < frames.length; i++) {
      const step = (frames[i] as Frame).belt - (frames[i - 1] as Frame).belt;
      expect(step).toBeGreaterThanOrEqual(0);
      if (step < NOMINAL * 0.5) still++;
    }
    expect(still).toBe(0);
  });

  it("no frame steps much more than a frame's worth (at most 1.5x), and none less than half", () => {
    let most = 0;
    let least = 9;
    for (let i = 1; i < frames.length; i++) {
      const step = (frames[i] as Frame).belt - (frames[i - 1] as Frame).belt;
      most = Math.max(most, step);
      least = Math.min(least, step);
    }
    expect(most).toBeLessThanOrEqual(NOMINAL * 1.5);
    expect(least).toBeGreaterThanOrEqual(NOMINAL * 0.5);
  });

  it("the clock stays within the AHEAD limit of the host", () => {
    for (const f of frames) {
      const est = f.belt + LAG_TICKS;
      expect(est - f.hostBelt).toBeLessThanOrEqual(AHEAD_TICKS);
      expect(f.hostBelt - est).toBeLessThanOrEqual(AHEAD_TICKS + LAG_TICKS);
    }
  });

  it("the arms' clock never goes back, never stands, and keeps step with the belts", () => {
    const base = (frames[0] as Frame).arm.tick - ((frames[0] as Frame).belt + LAG_TICKS);
    for (let i = 1; i < frames.length; i++) {
      const a = (frames[i] as Frame).arm.tick - (frames[i - 1] as Frame).arm.tick;
      expect(a).toBeGreaterThanOrEqual(NOMINAL * 0.5);
      expect(a).toBeLessThanOrEqual(NOMINAL * 1.5);
      const off = (frames[i] as Frame).arm.tick - ((frames[i] as Frame).belt + LAG_TICKS) - base;
      expect(Math.abs(off)).toBeLessThanOrEqual(HOST_AHEAD_TICKS + AHEAD_TICKS);
    }
  });
});

describe("a pause while host ticks go on", () => {
  it.each(JITTERS)("holds the arms' pose and runs on with the belts (%i ms late)", (jitter) => {
    const frames = simulate(jitter, 5 + jitter, 90_000, [40_000, 52_000]);
    const at = (ms: number): Frame => frames.find((f) => f.t >= ms) as Frame;
    // The arms' clock holds from a moment into the pause (it reached the pause) to its end.
    const held = frames.filter((f) => f.t >= 41_000 && f.t < 52_000);
    for (const f of held) expect(f.arm.tick).toBe((held[0] as Frame).arm.tick);
    // The host ticks went on meanwhile, so the belts' clock and the arms' hold the same thing.
    expect(at(52_000).host - at(41_000).host).toBeGreaterThan(300);
    // After it both run on, one frame's worth, and stay together as before the pause.
    const after = frames.filter((f) => f.t > 56_000);
    const base = (at(30_000).arm.tick - (at(30_000).belt + LAG_TICKS)) as number;
    for (let i = 1; i < after.length; i++) {
      const a = (after[i] as Frame).arm.tick - (after[i - 1] as Frame).arm.tick;
      expect(a).toBeGreaterThanOrEqual(NOMINAL * 0.5);
      expect(a).toBeLessThanOrEqual(NOMINAL * 1.5);
      const off = (after[i] as Frame).arm.tick - ((after[i] as Frame).belt + LAG_TICKS) - base;
      expect(Math.abs(off)).toBeLessThanOrEqual(HOST_AHEAD_TICKS + AHEAD_TICKS);
    }
  });
});
