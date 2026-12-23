/** The player on a fake audio context: when anything is made or started, and what it keeps and drops. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUND } from "../../tuning";
import { arrange, levelAt, levelsOf, phaseAt } from "./arrange";
import { LEVELS, LOOPS } from "./effects";
import { createSoundPlayer, type LoopVoice, type MusicWish } from "./player";
import { TUNES } from "./tunes";

vi.mock("./arrange", async (original) => {
  const real = await original<typeof import("./arrange")>();
  return { ...real, arrange: vi.fn(real.arrange), phaseAt: vi.fn(real.phaseAt) };
});

class FakeParam {
  events: string[] = [];
  constructor(public value = 0) {}
  setValueAtTime(v: number, t: number) {
    this.events.push(`set ${v} ${t}`);
    return this;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(`ramp ${v} ${t}`);
    return this;
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.events.push(`exp ${v} ${t}`);
    return this;
  }
  cancelScheduledValues(t: number) {
    this.events.push(`cancel ${t}`);
    return this;
  }
  setTargetAtTime(v: number, t: number) {
    this.events.push(`target ${v} ${t}`);
    return this;
  }
}

class FakeNode {
  gain = new FakeParam(1);
  pan = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam();
  ratio = new FakeParam();
  delayTime = new FakeParam();
  playbackRate = new FakeParam(1);
  type = "";
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  starts: number[][] = [];
  stops: number[][] = [];
  disconnects = 0;
  constructor(readonly kind: string) {}
  connect<T>(to: T): T {
    return to;
  }
  disconnect() {
    this.disconnects++;
  }
  start(...args: number[]) {
    this.starts.push(args);
  }
  stop(...args: number[]) {
    this.stops.push(args);
  }
  setPeriodicWave() {}
  /** The source ran out. */
  end() {
    this.onended?.();
  }
}

class FakeContext {
  state = "running";
  currentTime = 0;
  sampleRate = 100;
  destination = new FakeNode("destination");
  nodes: FakeNode[] = [];
  listeners: (() => void)[] = [];
  resumes = 0;
  suspends = 0;
  closed = false;
  resumeWorks = true;
  failing: Record<string, boolean> = {};
  constructor(private length = 0) {}
  private node(kind: string): FakeNode {
    if (this.failing[kind]) throw new Error(`no ${kind}`);
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  of(kind: string): FakeNode[] {
    return this.nodes.filter((n) => n.kind === kind);
  }
  createGain = () => this.node("gain");
  createBufferSource = () => this.node("source");
  createOscillator = () => this.node("osc");
  createBiquadFilter = () => this.node("filter");
  createDelay = () => this.node("delay");
  createDynamicsCompressor = () => this.node("limiter");
  createStereoPanner = () => this.node("panner");
  createPeriodicWave = () => ({});
  createBuffer = (_channels: number, length: number, sampleRate: number) => ({
    length,
    sampleRate,
    getChannelData: () => new Float32Array(length),
  });
  startRendering = () => Promise.resolve(this.createBuffer(1, this.length, this.sampleRate));
  addEventListener = (_type: string, fn: () => void) => void this.listeners.push(fn);
  setState(state: string) {
    if (this.state === state) return;
    this.state = state;
    for (const fn of this.listeners) fn();
  }
  /** Like the real one: the state changes after the call returns, in the order of the calls. */
  resume = () => {
    this.resumes++;
    return Promise.resolve().then(() => {
      if (this.resumeWorks) this.setState("running");
    });
  };
  suspend = () => {
    this.suspends++;
    return Promise.resolve().then(() => this.setState("suspended"));
  };
  close = () => {
    this.closed = true;
    this.state = "closed";
    return Promise.resolve();
  };
}

interface Options {
  state?: string;
  resumeWorks?: boolean;
  throwOnMake?: boolean;
}

function setup(options: Options = {}) {
  const made: FakeContext[] = [];
  let ms = 0;
  const waiting = new Set<() => void>();
  const player = createSoundPlayer({
    later: (fn) => {
      waiting.add(fn);
      return () => void waiting.delete(fn);
    },
    makeContext: () => {
      if (options.throwOnMake) throw new Error("no audio");
      const ctx = new FakeContext();
      ctx.state = options.state ?? "running";
      ctx.resumeWorks = options.resumeWorks ?? true;
      made.push(ctx);
      return ctx as unknown as AudioContext;
    },
    makeOffline: (length, rate) => {
      const ctx = new FakeContext(length);
      ctx.sampleRate = rate;
      return ctx as unknown as OfflineAudioContext;
    },
    clock: () => ms,
  });
  return {
    player,
    made,
    /** The newest context. */
    ctx: () => made[made.length - 1] as FakeContext,
    wait: (more: number) => {
      ms += more;
    },
    /** The fade before a rest or a close is over. */
    faded: () => {
      for (const fn of [...waiting]) {
        waiting.delete(fn);
        fn();
      }
    },
  };
}

/** Everything baked: bakes are chained promises, so one turn of the loop is enough. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function ready(options?: Options) {
  const t = setup(options);
  t.player.tap();
  await settle();
  return t;
}

const wish = (over: Partial<MusicWish> = {}): MusicWish => ({
  day: 1,
  dayMinutes: 30,
  seconds: 100,
  rate: 1,
  ...over,
});
const voice = (over: Partial<LoopVoice> = {}): LoopVoice => ({
  id: "a",
  loop: "mine",
  volume: 0.5,
  pan: 0.2,
  seed: 7,
  ...over,
});

/** The gain that was faded to nothing at `at`. */
const fadedAt = (ctx: FakeContext, at: number) =>
  ctx.of("gain").find((n) => n.gain.events.includes(`ramp 0 ${at}`));

beforeEach(() => {
  vi.mocked(arrange).mockClear();
  vi.mocked(phaseAt).mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("when anything is made", () => {
  it("nothing is made or played before a tap", () => {
    const t = setup();
    t.player.play("step", 1, 0, true);
    t.player.loops([voice()]);
    t.player.music(wish());
    t.player.setOn(true);
    t.player.setHidden(false);
    expect(t.made).toHaveLength(0);
  });

  it("nothing is made with the switch off, and a tap after it comes on makes one", () => {
    const t = setup();
    t.player.setOn(false);
    t.player.tap();
    t.player.tap();
    expect(t.made).toHaveLength(0);
    t.player.setOn(true);
    t.player.tap();
    expect(t.made).toHaveLength(1);
  });

  it("makes one context for all the taps that follow", () => {
    const t = setup();
    t.player.tap();
    t.player.tap();
    t.player.tap();
    expect(t.made).toHaveLength(1);
    expect(t.ctx().of("limiter")).toHaveLength(1);
    expect(t.ctx().of("limiter")[0]?.threshold.value).toBe(-10);
    expect(t.ctx().of("limiter")[0]?.ratio.value).toBe(12);
  });

  it("makes one at once when the page has been tapped before, and asks for an ambient session", () => {
    const session = { type: "auto" };
    vi.stubGlobal("navigator", { audioSession: session, userActivation: { hasBeenActive: true } });
    const t = setup();
    t.player.setOn(true);
    expect(t.made).toHaveLength(1);
    expect(session.type).toBe("ambient");
  });

  it("waits for a tap when the page has not been tapped", () => {
    vi.stubGlobal("navigator", { userActivation: { hasBeenActive: false } });
    const t = setup();
    t.player.setOn(true);
    expect(t.made).toHaveLength(0);
  });
});

describe("one-shot effects", () => {
  it("skips an effect that is not baked yet, then plays it", async () => {
    const t = setup();
    t.player.tap();
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("source")).toHaveLength(0);
    await settle();
    t.player.play("step", 0.5, -0.4, true);
    const [source] = t.ctx().of("source");
    expect(source?.starts).toHaveLength(1);
    expect(t.ctx().of("gain").at(-1)?.gain.value).toBeCloseTo(
      SOUND.effectVolume * LEVELS.step * 0.5,
    );
    expect(t.ctx().of("panner").at(-1)?.pan.value).toBe(-0.4);
  });

  it("starts nothing while the context is not running", async () => {
    const t = await ready({ state: "suspended", resumeWorks: false });
    t.player.play("step", 1, 0, true);
    t.player.loops([voice()]);
    t.player.music(wish());
    expect(t.ctx().of("source")).toHaveLength(0);
    expect(t.ctx().of("delay")).toHaveLength(0);
    t.ctx().setState("running");
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("source").length).toBeGreaterThan(0);
  });

  it("lets go of every node when a sound has ended", async () => {
    const t = await ready();
    t.player.play("step", 1, 0.3, true);
    const source = t.ctx().of("source")[0];
    const gain = t.ctx().of("gain").at(-1);
    const panner = t.ctx().of("panner").at(-1);
    source?.end();
    expect(source?.disconnects).toBeGreaterThan(0);
    expect(gain?.disconnects).toBeGreaterThan(0);
    expect(panner?.disconnects).toBeGreaterThan(0);
  });

  it("others and places take at most 6 of the 12 voices", async () => {
    const t = await ready();
    const sources = () => t.ctx().of("source");
    for (let i = 0; i < 8; i++) t.player.play("place", 1, 0, false);
    expect(sources()).toHaveLength(6);
    for (let i = 0; i < 6; i++) t.player.play("pickUp", 1, 0, true);
    expect(sources()).toHaveLength(12);
    t.player.play("place", 1, 0, false);
    expect(sources()).toHaveLength(12);
  });

  it("an own sound steals the oldest place sound when all 12 are taken", async () => {
    const t = await ready();
    const sources = () => t.ctx().of("source");
    for (let i = 0; i < 6; i++) t.player.play("place", 1, 0, false);
    for (let i = 0; i < 6; i++) t.player.play("pickUp", 1, 0, true);
    t.player.play("dayPassed", 1, 0, true);
    expect(sources()).toHaveLength(13);
    expect(sources()[0]?.stops[0]?.[0]).toBeCloseTo(0.012);
    expect(sources()[1]?.stops).toHaveLength(0);
    // The place sound's voice is free again, but twelve are still taken.
    t.player.play("place", 1, 0, false);
    expect(sources()).toHaveLength(13);
    sources()[2]?.end();
    sources()[3]?.end();
    t.player.play("place", 1, 0, false);
    expect(sources()).toHaveLength(14);
  });
});

describe("loops", () => {
  it("starts a voice with a pitch within 3% and an offset inside the loop", async () => {
    const t = await ready();
    t.player.loops([voice({ seed: 1 }), voice({ id: "b", seed: 2 }), voice({ id: "c", seed: 3 })]);
    const sources = t.ctx().of("source");
    expect(sources).toHaveLength(3);
    const rates = sources.map((s) => s.playbackRate.value);
    for (const rate of rates) {
      expect(rate).toBeGreaterThanOrEqual(0.97);
      expect(rate).toBeLessThanOrEqual(1.03);
    }
    for (const s of sources) {
      expect(s.loop).toBe(true);
      const offset = s.starts[0]?.[1] ?? -1;
      expect(offset).toBeGreaterThanOrEqual(0);
      expect(offset).toBeLessThan(LOOPS.mine.length);
    }
    expect(new Set(rates).size).toBe(3);
  });

  it("fades in over 0.3 s to the level of the machine", async () => {
    const t = await ready();
    t.ctx().currentTime = 5;
    t.player.loops([voice()]);
    const gain = t.ctx().of("gain").at(-1);
    expect(gain?.gain.events).toEqual([
      "set 0 5",
      `ramp ${SOUND.effectVolume * LEVELS.mine * 0.5} 5.3`,
    ]);
  });

  it("a voice with the same id is only updated: no new source, smooth ramps", async () => {
    const t = await ready();
    t.player.loops([voice()]);
    t.ctx().currentTime = 6;
    const gain = t.ctx().of("gain").at(-1);
    const events = gain?.gain.events.length ?? 0;
    t.player.loops([voice()]);
    expect(gain?.gain.events).toHaveLength(events);
    t.player.loops([voice({ volume: 1, pan: -0.5 })]);
    expect(t.ctx().of("source")).toHaveLength(1);
    expect(gain?.gain.events.slice(events).join()).toContain("ramp");
    expect(t.ctx().of("panner").at(-1)?.pan.events.join()).toContain("target -0.5");
    expect(t.ctx().of("source")[0]?.stops).toHaveLength(0);
  });

  it("a voice that is no longer wanted fades out, and a new one starts at once", async () => {
    const t = await ready();
    t.player.loops([voice()]);
    t.ctx().currentTime = 6;
    t.player.loops([]);
    expect(t.ctx().of("source")[0]?.stops[0]?.[0]).toBeCloseTo(6.32);
    expect(t.ctx().of("gain").at(-1)?.gain.events.at(-1)).toBe("ramp 0 6.3");
    t.player.loops([voice()]);
    expect(t.ctx().of("source")).toHaveLength(2);
    t.ctx().of("source")[0]?.end();
    expect(t.ctx().of("source")[0]?.disconnects).toBeGreaterThan(0);
  });

  it("a loop that is baked later joins in", async () => {
    const t = setup();
    t.player.tap();
    t.player.loops([voice()]);
    expect(t.ctx().of("source")).toHaveLength(0);
    await settle();
    expect(t.ctx().of("source")).toHaveLength(1);
  });
});

describe("the context's life", () => {
  it("resumes a context that was interrupted, and does not replace it", async () => {
    const t = await ready();
    t.ctx().setState("interrupted");
    t.wait(100);
    t.player.tap();
    await settle();
    expect(t.ctx().resumes).toBe(1);
    expect(t.ctx().state).toBe("running");
    t.wait(1000);
    t.ctx().currentTime = 1;
    t.player.tap();
    expect(t.made).toHaveLength(1);
  });

  it("replaces a context that a resume did not help, at the next tap more than 0.5 s later", async () => {
    const t = await ready({ state: "suspended", resumeWorks: false });
    expect(t.ctx().resumes).toBe(1);
    t.wait(200);
    t.player.tap();
    expect(t.made).toHaveLength(1);
    t.wait(600);
    t.player.tap();
    expect(t.made).toHaveLength(2);
    expect(t.made[0]?.closed).toBe(true);
  });

  it("replaces a running context whose clock stands still", async () => {
    const t = await ready();
    t.wait(700);
    t.player.tap();
    expect(t.made).toHaveLength(2);
  });

  it("keeps a running context whose clock moves", async () => {
    const t = await ready();
    t.wait(700);
    t.ctx().currentTime = 0.7;
    t.player.tap();
    t.wait(700);
    t.ctx().currentTime = 1.4;
    t.player.tap();
    expect(t.made).toHaveLength(1);
  });

  it("the baked sounds are kept for the next context", async () => {
    const t = await ready();
    t.wait(700);
    t.player.tap();
    expect(t.made).toHaveLength(2);
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("source")).toHaveLength(1);
  });

  it("a context that throws breaks nothing", async () => {
    const t = setup({ throwOnMake: true });
    expect(() => {
      t.player.tap();
      t.player.play("step", 1, 0, true);
      t.player.loops([voice()]);
      t.player.music(wish());
      t.player.setOn(false);
      t.player.setOn(true);
      t.player.setHidden(true);
      t.player.setHidden(false);
      t.player.destroy();
    }).not.toThrow();
  });

  it("a node that throws while it plays breaks nothing", async () => {
    const t = await ready();
    t.ctx().failing = { source: true, osc: true };
    expect(() => {
      t.player.play("step", 1, 0, true);
      t.player.loops([voice()]);
      t.player.music(wish());
      t.player.music(wish({ seconds: 101 }));
    }).not.toThrow();
    // The music tries again later, not every frame.
    const made = t.ctx().of("gain").length;
    t.player.music(wish({ seconds: 102 }));
    expect(t.ctx().of("gain")).toHaveLength(made);
  });

  it("a context that fails while it is made is closed and left alone", () => {
    const t = createSoundPlayer({
      makeContext: () => {
        const ctx = new FakeContext();
        ctx.failing = { limiter: true };
        bad.push(ctx);
        return ctx as unknown as AudioContext;
      },
    });
    const bad: FakeContext[] = [];
    expect(() => t.tap()).not.toThrow();
    expect(bad[0]?.closed).toBe(true);
  });

  it("destroy closes the context and nothing sounds after it", async () => {
    const t = await ready();
    t.player.destroy();
    expect(t.ctx().closed).toBe(true);
    t.player.tap();
    t.player.play("step", 1, 0, true);
    expect(t.made).toHaveLength(1);
    expect(t.ctx().of("source")).toHaveLength(0);
  });
});

describe("hidden and the switch", () => {
  it("hidden cuts off the effects, fades the music, then suspends", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.player.loops([voice()]);
    t.player.play("step", 1, 0, true);
    // A context that runs at once builds its buses twice: these are the ones in use.
    const [, , effects, music] = t.ctx().of("gain");
    t.player.setHidden(true);
    for (const source of t.ctx().of("source")) expect(source.stops.length).toBeGreaterThan(0);
    expect(music?.gain.events).toContain(`ramp 0 ${10 + SOUND.musicQuietSeconds}`);
    expect(t.ctx().suspends).toBe(0);
    expect(music?.disconnects).toBe(0);
    t.faded();
    expect(t.ctx().suspends).toBe(1);
    expect(effects?.disconnects).toBeGreaterThan(0);
    expect(music?.disconnects).toBeGreaterThan(0);
    // Hidden: frames may still come, and nothing starts.
    const delays = t.ctx().of("delay").length;
    t.ctx().currentTime = 11;
    t.player.music(wish({ seconds: 101 }));
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("delay")).toHaveLength(delays);
  });

  it("shown soon resumes, and the music comes back at a bar and the loops with it", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.player.loops([voice()]);
    t.player.setHidden(true);
    t.faded();
    await settle();
    const delays = t.ctx().of("delay").length;
    const sources = t.ctx().of("source").length;
    const oscs = t.ctx().of("osc").length;
    t.wait(500);
    t.ctx().currentTime = 20;
    t.player.setHidden(false);
    await settle();
    expect(t.ctx().resumes).toBe(1);
    expect(t.ctx().state).toBe("running");
    expect(t.ctx().of("delay")).toHaveLength(delays + 1);
    expect(t.ctx().of("source")).toHaveLength(sources + 1);
    // Every note starts at or after the start of the bar: none is late, none halfway.
    const started = t.ctx().of("osc").slice(oscs);
    expect(started.length).toBeGreaterThan(0);
    for (const osc of started) expect(osc.starts[0]?.[0]).toBeGreaterThanOrEqual(20.05 - 1e-9);
  });

  it("the switch off drops everything and suspends; on resumes", async () => {
    const t = await ready();
    t.player.setOn(false);
    expect(t.ctx().suspends).toBe(1);
    t.player.play("step", 1, 0, true);
    t.player.tap();
    expect(t.ctx().of("source")).toHaveLength(0);
    t.player.setOn(true);
    expect(t.ctx().state).toBe("running");
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("source")).toHaveLength(1);
  });

  it("shown after a long time: nothing is guessed or started, the next frame starts it", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.player.loops([voice()]);
    t.player.setHidden(true);
    t.faded();
    await settle();
    const delays = t.ctx().of("delay").length;
    const sources = t.ctx().of("source").length;
    t.wait(5000);
    t.ctx().currentTime = 20;
    t.player.setHidden(false);
    await settle();
    expect(t.ctx().state).toBe("running");
    expect(t.ctx().of("delay")).toHaveLength(delays);
    expect(t.ctx().of("source")).toHaveLength(sources);
    // The next frame brings the facts again.
    t.player.music(wish({ seconds: 105 }));
    t.player.loops([voice()]);
    expect(t.ctx().of("delay")).toHaveLength(delays + 1);
    expect(t.ctx().of("source")).toHaveLength(sources + 1);
  });

  it("a quick hide and show: the suspend lands late and the context is resumed anyway", async () => {
    const t = await ready();
    t.player.setHidden(true);
    t.player.setHidden(false);
    await settle();
    expect(t.ctx().state).toBe("running");
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("source")).toHaveLength(1);
  });

  it("the switch off and on at once: the suspend lands late and the context is resumed anyway", async () => {
    const t = await ready();
    t.player.setOn(false);
    t.player.setOn(true);
    await settle();
    expect(t.ctx().state).toBe("running");
    t.player.play("step", 1, 0, true);
    expect(t.ctx().of("source")).toHaveLength(1);
  });

  it("a context that becomes suspended while sound is wanted is resumed", async () => {
    const t = await ready();
    t.ctx().setState("suspended");
    await settle();
    expect(t.ctx().resumes).toBe(1);
    expect(t.ctx().state).toBe("running");
  });

  it("a context suspended by the page itself is left alone", async () => {
    const t = await ready();
    t.player.setHidden(true);
    await settle();
    expect(t.ctx().state).toBe("suspended");
    expect(t.ctx().resumes).toBe(0);
  });

  it("every statechange back to running starts the music and the loops again", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.player.loops([voice()]);
    expect(t.ctx().of("delay")).toHaveLength(1);
    t.ctx().setState("interrupted");
    t.ctx().currentTime = 14;
    t.ctx().setState("running");
    expect(t.ctx().of("delay")).toHaveLength(2);
    expect(t.ctx().of("source")).toHaveLength(2);
    expect(t.ctx().of("source")[0]?.stops.length).toBeGreaterThan(0);
  });
});

describe("music", () => {
  const frames = (t: Awaited<ReturnType<typeof ready>>, from: number, count: number, over = {}) => {
    for (let i = 0; i < count; i++) {
      t.ctx().currentTime = from + i / 60;
      t.player.music(wish({ seconds: 100 + i / 60, ...over }));
    }
  };

  it("is cheap when nothing changes: the arrangement is worked out once", async () => {
    const t = await ready();
    frames(t, 5, 300);
    expect(arrange).toHaveBeenCalledTimes(1);
    expect(phaseAt).toHaveBeenCalledTimes(1);
    expect(t.ctx().of("delay")).toHaveLength(1);
    expect(t.ctx().of("osc").length).toBeGreaterThan(10);
  });

  it("never plays a note that is already late", async () => {
    const t = await ready();
    t.ctx().currentTime = 5;
    t.player.music(wish());
    for (const osc of t.ctx().of("osc")) {
      expect(osc.starts[0]?.[0]).toBeGreaterThanOrEqual(5.05 - 1e-9);
      expect(osc.starts[0]?.[0]).toBeLessThan(6.1);
    }
  });

  it("sound off and on again during the fade: the music comes back up, nothing is cut", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    const music = t.ctx().of("gain")[3];
    t.player.setOn(false);
    t.ctx().currentTime = 10.5;
    t.player.setOn(true);
    t.faded();
    expect(t.ctx().suspends).toBe(0);
    expect(music?.disconnects).toBe(0);
    expect(music?.gain.events.at(-1)).toBe(
      `ramp ${SOUND.musicVolume} ${10.5 + SOUND.musicQuietSeconds}`,
    );
  });

  it("off, on and off again: each fade starts where the music is, without a jump", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    const music = t.ctx().of("gain")[3];
    t.player.setOn(false);
    t.ctx().currentTime = 10.5;
    t.player.setOn(true);
    t.ctx().currentTime = 10.7;
    t.player.setOn(false);
    // Half way down, then a fifth of the way back up.
    const [set, ramp] = music?.gain.events.slice(-2) ?? [];
    expect(Number(set?.split(" ")[1])).toBeCloseTo(SOUND.musicVolume * 0.6, 6);
    expect(ramp).toBe(`ramp 0 ${10.7 + SOUND.musicQuietSeconds}`);
  });

  it("interrupted during the fade: coming back resumes without another tap", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.player.setHidden(true);
    t.ctx().setState("interrupted");
    t.player.setHidden(false);
    await settle();
    expect(t.ctx().state).toBe("running");
  });

  it("leaving fades the music and then closes", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.player.destroy();
    expect(t.ctx().closed).toBe(false);
    expect(t.ctx().of("gain")[3]?.gain.events).toContain(`ramp 0 ${10 + SOUND.musicQuietSeconds}`);
    t.faded();
    expect(t.ctx().closed).toBe(true);
  });

  it("fades to the next tune and lets go of the old one after", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish({ seconds: 269.8 }));
    t.ctx().currentTime = 10.4;
    t.player.music(wish({ seconds: 270.2 }));
    expect(t.ctx().of("delay")).toHaveLength(2);
    const old = fadedAt(t.ctx(), 10.4 + SOUND.musicFadeSeconds);
    expect(old).toBeDefined();
    expect(old?.disconnects).toBe(0);
    for (let i = 1; i <= 8; i++) {
      t.ctx().currentTime = 10.4 + i * 0.55;
      t.player.music(wish({ seconds: 270.2 + i * 0.55 }));
    }
    expect(old?.disconnects).toBeGreaterThan(0);
    expect(t.ctx().of("delay")).toHaveLength(2);
  });

  it("null fades out and lets go after it; it can start again", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.ctx().currentTime = 10.2;
    t.player.music(null);
    const bus = fadedAt(t.ctx(), 10.2 + SOUND.musicOutSeconds);
    expect(bus).toBeDefined();
    expect(bus?.disconnects).toBe(0);
    // The notes go on to the end of the fade, not only as far as they were handed over before.
    const last = Math.max(
      ...t
        .ctx()
        .of("osc")
        .map((o) => o.starts[0]?.[0] ?? 0),
    );
    expect(last).toBeGreaterThan(10.2 + SOUND.musicOutSeconds - 0.5);
    t.ctx().currentTime = 10.3 + SOUND.musicOutSeconds;
    t.player.music(null);
    expect(bus?.disconnects).toBeGreaterThan(0);
    t.player.music(wish());
    expect(t.ctx().of("delay")).toHaveLength(2);
  });

  it("a jump of the day clock, a step back, a new day or day length starts it again", async () => {
    const t = await ready();
    const delays = () => t.ctx().of("delay").length;
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.ctx().currentTime = 10.2;
    t.player.music(wish({ seconds: 100.2 }));
    expect(delays()).toBe(1);
    t.ctx().currentTime = 10.4;
    t.player.music(wish({ seconds: 110 }));
    expect(delays()).toBe(2);
    expect(fadedAt(t.ctx(), 10.4 + SOUND.musicAgainSeconds)).toBeDefined();
    t.ctx().currentTime = 10.6;
    t.player.music(wish({ seconds: 104 }));
    expect(delays()).toBe(3);
    t.ctx().currentTime = 10.8;
    t.player.music(wish({ seconds: 104.2, day: 2 }));
    expect(delays()).toBe(4);
    t.ctx().currentTime = 11;
    t.player.music(wish({ seconds: 104.4, day: 2, dayMinutes: 60 }));
    expect(delays()).toBe(5);
    // A small step is none.
    t.ctx().currentTime = 11.2;
    t.player.music(wish({ seconds: 107, day: 2, dayMinutes: 60 }));
    expect(delays()).toBe(5);
  });

  it("at another rate only the tune follows the clock", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish({ rate: 10 }));
    t.ctx().currentTime = 10.2;
    t.player.music(wish({ rate: 10, seconds: 160 }));
    t.ctx().currentTime = 10.4;
    t.player.music(wish({ rate: 10, seconds: 90 }));
    expect(t.ctx().of("delay")).toHaveLength(1);
    t.ctx().currentTime = 10.6;
    t.player.music(wish({ rate: 10, seconds: 300 }));
    expect(t.ctx().of("delay")).toHaveLength(2);
  });

  it("after a gap longer than the lookahead it starts again at a bar", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish());
    t.ctx().currentTime = 10.8;
    t.player.music(wish({ seconds: 100.8 }));
    expect(t.ctx().of("delay")).toHaveLength(1);
    t.ctx().currentTime = 12.5;
    t.player.music(wish({ seconds: 102.5 }));
    expect(t.ctx().of("delay")).toHaveLength(2);
  });

  it("started halfway the fade into a rest, it starts at that level and goes on down", async () => {
    const busy = phaseAt(30, 1000);
    const blocks = arrange("busy", 1, busy.end - busy.start + 60);
    const rest = blocks.find((b) => b.section === null || b.level < 1);
    const at = (rest?.at ?? 0) - 1;
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish({ seconds: busy.start + at }));
    // It starts at the bar line at or before `at`: the level is that of the bar line.
    const bar = 240 / TUNES.busy.bpm;
    const begin = Math.floor(at / bar + 1e-6) * bar;
    const level = levelAt(levelsOf(blocks, SOUND.musicRestFadeSeconds).band, begin);
    expect(level).toBeGreaterThan(0);
    expect(level).toBeLessThan(1);
    const band = t
      .ctx()
      .of("gain")
      .find((n) => n.gain.events[0] === `set ${level} 10.05`);
    expect(band?.gain.events[1]).toMatch(/^ramp 0 /);
  });

  it("is a different tune for the last minutes", async () => {
    const t = await ready();
    t.ctx().currentTime = 10;
    t.player.music(wish({ seconds: 1600 }));
    const bus = t
      .ctx()
      .of("gain")
      .find((n) => n.gain.events.some((e) => e.startsWith(`ramp ${TUNES.last.level} `)));
    expect(bus).toBeDefined();
  });
});
