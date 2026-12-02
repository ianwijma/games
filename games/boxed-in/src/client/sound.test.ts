import { expect, test } from "vitest";
import { createSound } from "./sound";

function fakeContext() {
  const log = { masters: 0, disconnects: 0, resumes: 0 };
  const node = () => ({ connect() {}, disconnect() {}, gain: { value: 0 } });
  const ctx = {
    state: "suspended" as string,
    sampleRate: 100,
    destination: {},
    createDynamicsCompressor: () => node(),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createGain: () => {
      log.masters++;
      const n = node();
      n.disconnect = () => void log.disconnects++;
      return n;
    },
    resume: () => {
      log.resumes++;
      ctx.state = "running";
      return Promise.resolve();
    },
  };
  return { ctx: ctx as unknown as AudioContext, raw: ctx, log };
}

test("enable on every tap keeps the master (playing sounds are not cut off)", () => {
  const f = fakeContext();
  const sound = createSound({ createContext: () => f.ctx });
  expect(sound.enable()).toBe(true);
  expect(f.log.masters).toBe(1);
  expect(f.log.resumes).toBe(1);
  sound.enable();
  sound.enable();
  expect(f.log.masters).toBe(1);
  expect(f.log.disconnects).toBe(0);
  // The browser suspends the context again: the next tap resumes it, still no new master.
  f.raw.state = "suspended";
  sound.enable();
  expect(f.log.resumes).toBe(2);
  expect(f.log.masters).toBe(1);
});

test("enable after a mute brings the sound back", () => {
  const f = fakeContext();
  const sound = createSound({ createContext: () => f.ctx });
  sound.enable();
  sound.setEnabled(false);
  expect(sound.enabled).toBe(false);
  expect(sound.enable()).toBe(true);
  expect(sound.enabled).toBe(true);
});
