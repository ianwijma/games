import { describe, expect, it } from "vitest";
import { createTipsStore, TIPS_KEY } from "./tips";

const memory = (initial?: string) => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(TIPS_KEY, initial);
  return {
    data,
    area: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    }),
  };
};

describe("tips store", () => {
  it("uses the documented key", () => {
    expect(TIPS_KEY).toBe("boxed-in:tips");
  });
  it("is on by default", () => {
    expect(createTipsStore(memory().area).get()).toBe(true);
  });
  it("is off only when 'off' is stored", () => {
    expect(createTipsStore(memory("off").area).get()).toBe(false);
    expect(createTipsStore(memory("on").area).get()).toBe(true);
    expect(createTipsStore(memory("junk").area).get()).toBe(true);
  });
  it("saves the choice and tells listeners", () => {
    const m = memory();
    const store = createTipsStore(m.area);
    let calls = 0;
    store.subscribe(() => calls++);
    store.set(false);
    expect(store.get()).toBe(false);
    expect(m.data.get(TIPS_KEY)).toBe("off");
    store.set(true);
    expect(m.data.get(TIPS_KEY)).toBe("on");
    expect(calls).toBe(2);
  });
  it("works when storage is blocked", () => {
    const store = createTipsStore(() => {
      throw new Error("blocked");
    });
    expect(store.get()).toBe(true);
    store.set(false);
    expect(store.get()).toBe(false);
  });
  it("works when storage throws on read and write", () => {
    const store = createTipsStore(() => ({
      getItem: () => {
        throw new Error("no");
      },
      setItem: () => {
        throw new Error("no");
      },
    }));
    expect(store.get()).toBe(true);
    store.set(false);
    expect(store.get()).toBe(false);
  });
});
