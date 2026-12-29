import { expect, it, vi } from "vitest";
import { createDesk, type Made } from "./sound";

/** As much of an AudioContext as a hit needs, and a list of what was started. */
function fakeContext() {
  const started: { pitch: number; samples: number }[] = [];
  const node = () => ({ connect: (to: unknown) => to, gain: { value: 0 }, pan: { value: 0 } });
  const ctx = {
    ...{ state: "running", currentTime: 1, sampleRate: 8000, destination: {} },
    ...{ createGain: node, createDynamicsCompressor: node, createStereoPanner: node },
    createBuffer: (_: number, length: number) => ({ length, copyToChannel: vi.fn() }),
    createBufferSource: () => {
      const source = { ...node(), buffer: { length: 0 }, playbackRate: { value: 1 } };
      return {
        ...source,
        start(this: typeof source) {
          started.push({ pitch: this.playbackRate.value, samples: this.buffer.length });
        },
      };
    },
  };
  return { ctx: ctx as unknown as AudioContext, started };
}

it("plays what a package worked out itself, beside its hits, and higher when asked", () => {
  const { ctx, started } = fakeContext();
  const paper = vi.fn<Made>(() => new Float32Array(77));
  const voices = { paper, click: { tones: [[900, 1, 0.01]], tick: [0, 0.001, 0] } } as const;
  const desk = createDesk({ voices, makeContext: () => ctx });
  desk.tap();
  // A few of the same kind, so two after each other are not alike.
  expect(new Set(paper.mock.calls.map(([, seed]) => seed)).size).toBeGreaterThan(2);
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
