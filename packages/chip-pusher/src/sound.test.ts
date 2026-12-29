import { describe, expect, it, vi } from "vitest";
import type { Knock } from "./engine";
import { CLAY, COINS, createSound, pickHits, ring } from "./sound";

const knock = (speed: number, on: Knock["on"] = "chip", what: Knock["what"] = "chip"): Knock => ({
  speed,
  what,
  on,
  x: 0,
  y: 0,
  z: 0,
});

describe("which hits are heard", () => {
  it("takes the loudest few, and leaves out what nobody hears", () => {
    const all = [knock(11), knock(40), knock(130), knock(60), knock(90)];
    const heard = pickHits(all, 99);
    expect(heard).toHaveLength(3);
    expect(heard[0]?.loud).toBeGreaterThan(heard[1]?.loud as number);
    expect(pickHits([knock(11)], 99)).toEqual([]);
  });

  it("stops when there was enough in this moment", () => {
    expect(pickHits([knock(100), knock(100)], 1)).toHaveLength(1);
    expect(pickHits([knock(100)], 0)).toEqual([]);
    expect(pickHits([knock(100)], -3)).toEqual([]);
  });

  it("knows what was hit", () => {
    const what = (k: Knock) => pickHits([k], 9)[0]?.what;
    expect(what(knock(100, "chip"))).toBe("piece");
    expect(what(knock(100, "floor"))).toBe("floor");
    expect(what(knock(100, "wall"))).toBe("wall");
    expect(what(knock(60, "pin"))).toBe("pin");
    expect(what(knock(100, "card"))).toBe("card");
    expect(what(knock(100, "floor", "card"))).toBe("card");
  });
});

describe("a hit", () => {
  it("is as loud as it may be, ends in silence, and is the same every time", () => {
    for (const voice of [CLAY, COINS]) {
      for (const tones of Object.values(voice)) {
        const samples = ring(tones, 44_100);
        expect(Math.max(...samples.map(Math.abs))).toBeCloseTo(0.9, 5);
        expect(Math.abs(samples.at(-1) as number)).toBeLessThan(0.01);
        expect(ring(tones, 44_100)).toEqual(samples);
      }
    }
  });

  it("is short for clay, and rings for metal", () => {
    expect(ring(COINS.piece, 44_100).length).toBeGreaterThan(ring(CLAY.piece, 44_100).length * 4);
  });
});

/** As much of an AudioContext as is used, and a list of what was started. */
function fakeContext(state: AudioContextState) {
  const started: string[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const node = (kind = "") => {
    const self = {
      connect: (to: unknown) => to,
      gain: param(),
      pan: param(),
      frequency: param(),
      buffer: null,
      start: () => started.push(kind),
      stop: vi.fn(),
    };
    return self;
  };
  const ctx = {
    state,
    currentTime: 1,
    sampleRate: 8000,
    destination: {},
    createGain: () => node(),
    createDynamicsCompressor: () => node(),
    createStereoPanner: () => node(),
    createBufferSource: () => node("hit"),
    createOscillator: () => node("note"),
    createBuffer: () => ({ copyToChannel: vi.fn() }),
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    suspend: vi.fn(async () => {
      ctx.state = "suspended";
    }),
    close: vi.fn(async () => {}),
  };
  return { ctx, started };
}

describe("sound", () => {
  it("starts at a tap, and not before", () => {
    const { ctx, started } = fakeContext("suspended");
    const makeContext = vi.fn(() => ctx as unknown as AudioContext);
    const sound = createSound({ makeContext });
    sound.hits([knock(100)]);
    expect(makeContext).not.toHaveBeenCalled();
    sound.tap();
    sound.tap();
    expect(makeContext).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalled();
    sound.hits([knock(100)]);
    sound.notes([{ hz: 800 }]);
    expect(started).toEqual(["hit", "note", "note"]);
  });

  it("is silent while it is off, and while the clock of the browser stands still", () => {
    const { ctx, started } = fakeContext("running");
    const sound = createSound({ makeContext: () => ctx as unknown as AudioContext });
    sound.on = false;
    sound.tap();
    sound.hits([knock(100)]);
    sound.on = true;
    sound.tap();
    ctx.state = "suspended";
    sound.hits([knock(100)]);
    expect(started).toEqual([]);
  });

  it("does not break a game when the browser has no sound", () => {
    const sound = createSound({
      makeContext: () => {
        throw new Error("no sound");
      },
    });
    expect(() => {
      sound.tap();
      sound.hits([knock(100)]);
      sound.notes([{ hz: 1 }]);
      sound.dispose();
    }).not.toThrow();
  });
});
