import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type AwakeHost, LOOKS, stayAwake } from "./stay-awake";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

interface Lock {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: string, on: () => void): void;
}

/** A browser that keeps its screen on when somebody asks, and says no as long as `grants` is false. */
function browser(grants = true) {
  const heard = new Map<string, Set<() => void>>();
  const page = { visibilityState: "visible" as DocumentVisibilityState };
  const locks: Lock[] = [];
  const state = { grants, asked: 0 };
  const host = {
    document: Object.assign(page, {
      addEventListener: (type: string, on: () => void) => {
        heard.set(type, (heard.get(type) ?? new Set()).add(on));
      },
      removeEventListener: (type: string, on: () => void) => {
        heard.get(type)?.delete(on);
      },
    }),
    wakeLock: {
      request: async () => {
        state.asked++;
        if (!state.grants) throw new Error("NotAllowedError");
        const hears: (() => void)[] = [];
        const lock: Lock = {
          released: false,
          release: async () => {
            lock.released = true;
            for (const on of hears) on();
          },
          addEventListener: (_, on) => void hears.push(on),
        };
        locks.push(lock);
        return lock;
      },
    },
  } as unknown as AwakeHost;
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const fire = async (type: string) => {
    for (const on of [...(heard.get(type) ?? [])]) on();
    await settle();
  };
  /** Another app, and back: the browser lets go of the screen by itself. */
  const hide = async (hidden: boolean) => {
    page.visibilityState = hidden ? "hidden" : "visible";
    if (hidden) for (const l of locks) l.released = true;
    await fire("visibilitychange");
  };
  const held = () => locks.filter((l) => !l.released).length;
  return { host, state, fire, hide, held, settle, locks };
}

test("the screen stays on for as long as somebody has a room", async () => {
  const b = browser();
  const stop = stayAwake(b.host);
  await b.settle();
  expect(b.held()).toBe(1);
  // It has it already, so a touch asks for nothing.
  await b.fire("pointerdown");
  expect(b.state.asked).toBe(1);
  stop();
  await b.settle();
  expect(b.held()).toBe(0);
  await b.fire("pointerdown");
  await vi.advanceTimersByTimeAsync(LOOKS * 3);
  expect(b.state.asked).toBe(1);
});

test("back from another app it asks again, and not while the page is out of sight", async () => {
  const b = browser();
  stayAwake(b.host);
  await b.settle();
  await b.hide(true);
  expect(b.held()).toBe(0);
  await vi.advanceTimersByTimeAsync(LOOKS * 3);
  expect(b.state.asked).toBe(1);
  await b.hide(false);
  expect(b.held()).toBe(1);
});

// An iPhone says no at the moment a finger goes down, and yes when it comes up again.
test.each(["pointerup", "touchend", "click", "keydown"])(
  "a browser that says no is asked again at the next %s",
  async (touch) => {
    const b = browser(false);
    stayAwake(b.host);
    await b.settle();
    await b.fire("pointerdown");
    expect(b.held()).toBe(0);
    b.state.grants = true;
    await b.fire(touch);
    expect(b.held()).toBe(1);
  },
);

test("when the phone lets go of it by itself it asks again, without a touch", async () => {
  const b = browser();
  stayAwake(b.host);
  await b.settle();
  await b.locks[0]?.release();
  await b.settle();
  expect(b.held()).toBe(1);
  expect(b.state.asked).toBe(2);
  // And also when nothing tells that it is gone.
  for (const l of b.locks) l.released = true;
  await vi.advanceTimersByTimeAsync(LOOKS);
  expect(b.held()).toBe(1);
});

test("whoever leaves while the browser still thinks about it does not keep the screen on", async () => {
  const b = browser();
  stayAwake(b.host)();
  await b.settle();
  expect(b.state.asked).toBe(1);
  expect(b.held()).toBe(0);
});

test("an old browser without it just goes on", () => {
  const { host } = browser();
  expect(() => stayAwake({ document: host.document })()).not.toThrow();
});
