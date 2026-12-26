/** The loudspeaker: what it plays, in which order it has the sounds made, and what happens when the browser is difficult. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NAMES, type SoundName, soundOf } from "./bank";
import { type Keeps, Mixer } from "./mixer";

/** Just enough of a browser: it only writes down what happens. */
class Param {
  value = 0;
  goal = 0;
  setTargetAtTime(goal: number) {
    this.goal = goal;
  }
  setValueAtTime(value: number) {
    this.value = value;
  }
}
class Node {
  gain = new Param();
  pan = new Param();
  frequency = new Param();
  playbackRate = new Param();
  threshold = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  buffer: { made: number } | null = null;
  loop = false;
  type = "";
  stopped = false;
  onended: (() => void) | null = null;
  connect<T>(to: T): T {
    return to;
  }
  disconnect() {}
  start() {
    playing.push(this);
  }
  stop() {
    this.stopped = true;
  }
}
let playing: Node[] = [];
let contexts: Browser[] = [];
/** What the next one does with a touch. */
let wakes = true;
class Browser {
  state = "suspended";
  currentTime = 1;
  destination = {};
  constructor() {
    contexts.push(this);
  }
  createGain = () => new Node();
  createStereoPanner = () => new Node();
  createBiquadFilter = () => new Node();
  createDynamicsCompressor = () => new Node();
  createBufferSource = () => new Node();
  createBuffer = (_: number, made: number) => ({ made, duration: 1, copyToChannel: () => {} });
  async resume() {
    if (wakes) this.state = "running";
  }
  async suspend() {
    this.state = "suspended";
  }
  async close() {
    this.state = "closed";
  }
}
/** The worker, that makes nothing until the test says so. */
let asked: SoundName[] = [];
let worker: { onmessage: ((e: { data: unknown }) => void) | null } | null = null;
class Baker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    worker = this;
  }
  postMessage(name: SoundName) {
    asked.push(name);
  }
  terminate() {}
}
const bakes = (times = 1) => {
  for (let k = 0; k < times; k++) {
    const name = asked[asked.length - 1];
    worker?.onmessage?.({ data: { name, data: new Float32Array(10) } });
  }
};

let mixer: Mixer;
beforeEach(() => {
  [playing, contexts, asked, worker, wakes] = [[], [], [], null, true];
  vi.stubGlobal("AudioContext", Browser);
  vi.stubGlobal("Worker", Baker);
  mixer = new Mixer();
});
afterEach(() => vi.unstubAllGlobals());
const all = () => bakes(NAMES.length);

describe("the loudspeaker", () => {
  test("before a touch there is nothing, and that is no problem", () => {
    mixer.play("pistol");
    mixer.keep(new Map([["a", { name: "horn" }]]));
    mixer.tune(1, 900);
    expect(mixer.now).toBeNull();
    expect(contexts).toHaveLength(0);
  });
  test("one at a time, everything short first, and what somebody needs now before all of that", () => {
    mixer.wake();
    expect(asked).toHaveLength(1);
    expect(soundOf(asked[0] as SoundName).round).toBe(false);
    // It is not there yet: late is worse than never.
    mixer.play("win");
    mixer.keep(new Map([["a", { name: "diesel" }]]));
    expect(playing).toHaveLength(0);
    bakes();
    expect(asked[1]).toBe("diesel");
    bakes();
    expect(asked[2]).toBe("win");
    all();
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked.filter((n) => soundOf(n).round)).toEqual(["diesel"]);
    mixer.play("win");
    expect(playing).toHaveLength(1);
  });
  test("the same one twice at the same moment is one, and only the loudest stay when there are too many", () => {
    mixer.wake();
    all();
    const [ctx] = contexts as [Browser];
    mixer.play("pistol");
    mixer.play("pistol");
    expect(playing).toHaveLength(1);
    // More soft steps than there is room for, all within the second that each of them lasts, and then a blast.
    for (let k = 0; k < 33; k++) {
      ctx.currentTime += 0.029;
      mixer.play("stepA", { loud: 0.5 + k / 100 });
    }
    expect(playing.filter((p) => !p.stopped).length).toBeLessThanOrEqual(30);
    const before = playing.length;
    mixer.play("blast");
    expect(playing).toHaveLength(before + 1);
    // The pistol is louder than any step, so it plays on.
    expect(playing[0]?.stopped).toBe(false);
  });
  test("what goes on begins once, changes, and ends when nobody names it any more", () => {
    mixer.wake();
    const horn = (loud: number): Map<string, Keeps> => new Map([["me", { name: "horn", loud }]]);
    mixer.keep(horn(1));
    all();
    mixer.keep(horn(1));
    mixer.keep(horn(0.5));
    expect(playing).toHaveLength(1);
    expect(playing[0]).toMatchObject({ loop: true, stopped: false });
    mixer.keep(new Map());
    expect(playing[0]?.stopped).toBe(true);
  });
  test("off, or in another tab: silence, and it comes back", async () => {
    mixer.wake();
    all();
    mixer.turn(false);
    await Promise.resolve();
    expect(mixer.now).toBeNull();
    mixer.play("pistol");
    // A touch does not wake what they turned off.
    mixer.wake();
    expect(playing).toHaveLength(0);
    mixer.turn(true);
    await Promise.resolve();
    mixer.play("pistol");
    expect(playing).toHaveLength(1);
  });
  test("a phone that never gives the old one back gets a new one, and nothing is made twice", () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(1000);
    mixer.wake();
    all();
    const many = asked.length;
    const [old] = contexts as [Browser];
    // Somebody called.
    [old.state, wakes] = ["interrupted", false];
    mixer.wake();
    expect(contexts).toHaveLength(1);
    clock.mockReturnValue(1700);
    wakes = true;
    mixer.wake();
    expect(contexts).toHaveLength(2);
    expect(old.state).toBe("closed");
    expect(asked).toHaveLength(many);
    mixer.play("pistol");
    expect(playing).toHaveLength(1);
    clock.mockRestore();
  });
  test("without a worker the page makes them itself", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "Worker",
      class {
        constructor() {
          throw new Error("not here");
        }
      },
    );
    mixer.wake();
    await vi.advanceTimersByTimeAsync(200);
    expect(mixer.has(NAMES[0] as SoundName)).toBe(true);
    vi.useRealTimers();
  });
  test("somebody left, and came back: what was made is still there", () => {
    mixer.wake();
    all();
    mixer.close();
    expect(mixer.now).toBeNull();
    const many = asked.length;
    mixer.wake();
    expect(asked).toHaveLength(many);
    mixer.play("pistol");
    expect(playing).toHaveLength(1);
  });
});
