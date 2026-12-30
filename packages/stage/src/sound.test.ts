import { expect, it, vi } from "vitest";
import { createDesk, type Made } from "./sound";

/** A value that slides: `at` says where it is going at a moment. */
function fakeParam() {
  let plans: { to: number; from: number }[] = [];
  return {
    value: 0,
    cancelScheduledValues(from: number) {
      plans = plans.filter((plan) => plan.from < from);
    },
    setTargetAtTime(to: number, from: number) {
      plans.push({ to, from });
    },
    at: (time: number) => plans.filter((plan) => plan.from <= time).at(-1)?.to,
  };
}

/**
 * As much of an AudioContext as a hit and a hum need, a list of what was started, and how loud everything
 * is that was made, in that order.
 */
function fakeContext() {
  const started: { pitch: number; samples: number }[] = [];
  const louds: ReturnType<typeof fakeParam>[] = [];
  const node = () => {
    const gain = fakeParam();
    louds.push(gain);
    return { connect: (to: unknown) => to, gain, pan: fakeParam() };
  };
  const tone = () => ({ ...node(), frequency: fakeParam(), start: vi.fn() });
  const ctx = {
    ...{ state: "running", currentTime: 1, sampleRate: 8000, destination: {} },
    ...{ createGain: node, createDynamicsCompressor: node, createStereoPanner: node },
    ...{ createOscillator: tone, createBiquadFilter: tone },
    createBuffer: (_: number, length: number) => ({ length, copyToChannel: vi.fn() }),
    createBufferSource: () => {
      const playbackRate = Object.assign(fakeParam(), { value: 1 });
      const source = { ...node(), buffer: { length: 0 }, playbackRate, loop: false };
      return {
        ...source,
        start(this: typeof source) {
          started.push({ pitch: this.playbackRate.value, samples: this.buffer.length });
        },
      };
    },
  };
  /** How loud what slides is going to be at a moment. */
  const going = (time: number) => louds.flatMap((loud) => loud.at(time) ?? []);
  const wait = (seconds: number) => {
    ctx.currentTime += seconds;
  };
  return { ctx: ctx as unknown as AudioContext, started, going, wait };
}

it("plays what a package worked out itself, beside its hits, and higher when asked", () => {
  const { ctx, started } = fakeContext();
  const paper = vi.fn<Made>(() => new Float32Array(77));
  const voices = { paper, click: { tones: [[900, 1, 0.01]], tick: [0, 0.001, 0] } } as const;
  const desk = createDesk({ voices, makeContext: () => ctx });
  desk.tap();
  expect(paper).toHaveBeenCalledWith(8000, 1);
  desk.hits(() => [
    { what: "paper", loud: 1, x: 0, pitch: 1.5 },
    { what: "click", loud: 1, x: 0 },
  ]);
  expect(started).toEqual([
    { pitch: 1.5, samples: 77 },
    { pitch: 1, samples: 560 },
  ]);
});

it("makes one of each voice at the first tap, and a few more of what is hit, one at a time", () => {
  vi.useFakeTimers();
  const { ctx, started } = fakeContext();
  // Another one of the same kind is one sample longer, so you see which was played.
  const chip = vi.fn<Made>((_, seed) => new Float32Array(10 + seed));
  const never = vi.fn<Made>(() => new Float32Array(9));
  const desk = createDesk({ voices: { chip, never }, makeContext: () => ctx });
  const hit = () => desk.hits(() => [{ what: "chip", loud: 1, x: 0 }]);
  desk.tap();
  desk.tap();
  expect([chip, never].map(({ mock }) => mock.calls.length)).toEqual([1, 1]);
  hit();
  hit();
  // Nothing more while the hit itself is heard, and then never two in one go.
  expect(chip).toHaveBeenCalledTimes(1);
  for (const made of [2, 3, 4, 5]) {
    vi.advanceTimersToNextTimer();
    expect(chip).toHaveBeenCalledTimes(made);
  }
  expect(vi.getTimerCount()).toBe(0);
  started.length = 0;
  for (let i = 0; i < 5; i++) hit();
  // Now two after each other are not alike.
  expect(new Set(started.map(({ samples }) => samples)).size).toBe(5);
  expect(never).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

it("makes nothing more after it is put away", () => {
  vi.useFakeTimers();
  const chip = vi.fn<Made>(() => new Float32Array(9));
  const desk = createDesk({ voices: { chip }, makeContext: () => fakeContext().ctx });
  desk.tap();
  desk.hits(() => [{ what: "chip", loud: 1, x: 0 }]);
  desk.dispose();
  vi.runAllTimers();
  expect(chip).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

it("hums as long as it is called, and falls silent by itself when the page draws no more pictures", () => {
  const { ctx, going, wait } = fakeContext();
  const desk = createDesk({ voices: {}, makeContext: () => ctx });
  desk.tap();
  desk.hum(90, 0);
  expect(going(ctx.currentTime)).toEqual([]);
  // Also on a computer that draws five pictures a second.
  for (let i = 0; i < 20; i++) {
    desk.hum(90, 0.08);
    expect(going(ctx.currentTime + 0.2)).toEqual([0.08]);
    wait(0.2);
  }
  expect(going(ctx.currentTime + 1)).toEqual([0]);
  wait(60);
  desk.hum(90, 0.05);
  expect(going(ctx.currentTime)).toEqual([0.05]);
});

it("lets voices go on beside each other, each made once, and silent when nobody calls", () => {
  const { ctx, started, going, wait } = fakeContext();
  const rolls = vi.fn<Made>(() => new Float32Array(50));
  const rains = vi.fn<Made>(() => new Float32Array(60));
  const desk = createDesk({ voices: { rolls, rains }, makeContext: () => ctx });
  // Before the first tap nothing may be heard, and nothing breaks.
  desk.goes("rolls", { loud: 1 });
  desk.tap();
  desk.goes("rolls", { loud: 0 });
  expect(started).toEqual([]);
  for (let i = 0; i < 5; i++) {
    desk.goes("rolls", { loud: 0.3, pitch: 1.2, x: -200 });
    desk.goes("rains", { loud: 0.1 });
    wait(0.016);
  }
  // Each begins at its own pitch, and does not slide there first.
  expect(started).toEqual([
    { pitch: 1.2, samples: 50 },
    { pitch: 1, samples: 60 },
  ]);
  expect(going(ctx.currentTime)).toEqual([0.3, 0.1]);
  // The page is hidden: no more pictures, so no more calls.
  expect(going(ctx.currentTime + 1)).toEqual([0, 0]);
  desk.dispose();
  desk.goes("rolls", { loud: 0.3 });
  expect(started.length).toBe(2);
});
