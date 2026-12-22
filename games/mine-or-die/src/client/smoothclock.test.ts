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
  stepArmClock,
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

interface Lag {
  t: number;
  /** Host tick less the clock's estimate. */
  lag: number;
  est: number;
}

/**
 * A `SmoothClock` on news every `every` host ticks, up to `jitter` ms late, while the host hangs for
 * each `[from, to)` in `stalls` (ms): its ticks are lost, no news comes, and it goes on after.
 */
function lagRun(
  ahead: number,
  every: number,
  jitter: number,
  ms: number,
  stalls: [number, number][],
) {
  const rnd = mulberry32(99 + jitter);
  const clock = new SmoothClock(ahead);
  const pending: { at: number; tick: number }[] = [];
  let host = 0;
  let lastAt = 0;
  let heard = -1;
  const out: Lag[] = [];
  for (let t = 0; t <= ms; t += FRAME) {
    if (!stalls.some(([a, b]) => t >= a && t < b)) {
      const next = host + NOMINAL;
      if (Math.floor(host / every) !== Math.floor(next / every)) {
        lastAt = Math.max(lastAt, t + rnd() * jitter);
        pending.push({ at: lastAt, tick: Math.floor(next) });
      }
      host = next;
    }
    while (pending.length && (pending[0] as { at: number }).at <= t) {
      heard = Math.max(heard, (pending.shift() as { tick: number }).tick);
    }
    const est = clock.step(t, 1, heard);
    if (est >= 0) out.push({ t, lag: host - est, est });
  }
  return out;
}

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

describe.each([
  ["belts", AHEAD_TICKS, 14],
  ["host", HOST_AHEAD_TICKS, SNAPSHOT],
])("the %s clock after a host stall", (_name, ahead, every) => {
  const base = mean(
    lagRun(ahead, every, 100, 40_000, [])
      .filter((f) => f.t > 20_000)
      .map((f) => f.lag),
  );
  /** Seconds of the run `from` ms to `to` ms whose mean lag is more than `tol` ticks from the normal lag. */
  const off = (run: Lag[], from: number, to: number, tol: number): number => {
    let bad = 0;
    for (let s = from; s + 1000 <= to; s += 1000) {
      const m = mean(run.filter((f) => f.t >= s && f.t < s + 1000).map((f) => f.lag));
      if (Math.abs(m - base) > tol) bad++;
    }
    return bad;
  };

  it.each([300, 600, 900])(
    "is back at its normal lag within a few seconds of a %i ms stall",
    (d) => {
      const run = lagRun(ahead, every, 100, 60_000, [[20_000, 20_000 + d]]);
      expect(off(run, 20_000 + d + 5000, 60_000, 4)).toBe(0);
      for (let i = 1; i < run.length; i++) {
        const step = (run[i] as Lag).est - (run[i - 1] as Lag).est;
        // Never back; the safety limit may hold it still while the news is far behind, no more.
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThanOrEqual(NOMINAL * 1.25);
        if ((run[i] as Lag).t > 20_000 + d + 5000) expect(step).toBeGreaterThan(NOMINAL * 0.75);
      }
    },
  );

  it("is back at its normal lag after repeated stalls", () => {
    const stalls: [number, number][] = [];
    for (let i = 0; i < 6; i++) stalls.push([15_000 + i * 6000, 15_000 + i * 6000 + 300 + 100 * i]);
    const run = lagRun(ahead, every, 100, 70_000, stalls);
    expect(off(run, 50_000 + 4000, 70_000, 4)).toBe(0);
  });

  it("keeps the normal lag when the news is up to 400 ms late and nothing stalls", () => {
    const run = lagRun(ahead, every, 400, 60_000, []);
    const b = mean(run.filter((f) => f.t > 20_000).map((f) => f.lag));
    expect(Math.abs(b - base)).toBeLessThan(12);
  });
});

describe("a cheat time rate", () => {
  /** Arm clock frames with host ticks one frame's worth each (the rate is not in them), cheat rate 4 in the middle. */
  function cheatRun() {
    const clock = new SmoothClock(HOST_AHEAD_TICKS);
    let arm: ArmClock | null = null;
    let host = 0;
    let heard = -1;
    const out: { t: number; tick: number; rate: number }[] = [];
    for (let t = 0; t <= 60_000; t += FRAME) {
      const rate = t >= 20_000 && t < 40_000 ? 4 : 1;
      const next = host + NOMINAL;
      if (Math.floor(host / SNAPSHOT) !== Math.floor(next / SNAPSHOT)) heard = Math.floor(next);
      host = next;
      if (heard >= 0) {
        arm = stepArmClock(clock, arm, t, heard, rate);
        out.push({ t, tick: arm.tick, rate: arm.rate });
      }
    }
    return out;
  }

  it("moves the arms' clock every frame at rate 4 and back at 1, never freezing", () => {
    const run = cheatRun().filter((f) => f.t > WARM);
    for (let i = 1; i < run.length; i++) {
      const step = (run[i] as { tick: number }).tick - (run[i - 1] as { tick: number }).tick;
      expect(step).toBeGreaterThanOrEqual(NOMINAL * 0.5);
      expect(step).toBeLessThanOrEqual(NOMINAL * 1.5);
    }
    expect(run.some((f) => f.rate === 4)).toBe(true);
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
