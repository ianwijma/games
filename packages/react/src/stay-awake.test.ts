import { expect, test } from "vitest";
import { type AwakeHost, stayAwake } from "./stay-awake";

/** A browser that keeps its screen on when somebody asks, and says no as long as `grants` is false. */
function browser(grants = true) {
  const heard = new Map<string, Set<() => void>>();
  const page = { visibilityState: "visible" as DocumentVisibilityState };
  const locks: { released: boolean; release(): Promise<void> }[] = [];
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
        const lock = {
          released: false,
          release: async () => {
            lock.released = true;
          },
        };
        locks.push(lock);
        return lock;
      },
    },
  } as unknown as AwakeHost;
  const settle = () => new Promise((done) => setTimeout(done, 0));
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
  return { host, state, fire, hide, held, settle };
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
  expect(b.state.asked).toBe(1);
});

test("back from another app it asks again, and not while the page is out of sight", async () => {
  const b = browser();
  stayAwake(b.host);
  await b.settle();
  await b.hide(true);
  expect(b.held()).toBe(0);
  expect(b.state.asked).toBe(1);
  await b.hide(false);
  expect(b.held()).toBe(1);
});

test("a browser that says no is asked again at the next touch", async () => {
  const b = browser(false);
  stayAwake(b.host);
  await b.settle();
  expect(b.held()).toBe(0);
  b.state.grants = true;
  await b.fire("pointerdown");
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
