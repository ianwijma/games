import { createFakeClock } from "@games/relay-core";
import { describe, expect, test } from "vitest";
import {
  activeKey,
  createActiveMark,
  MARK_INTERVAL_MS,
  type MarkStorage,
  prepareReload,
  safeStorage,
} from "./room-mark";

function fakeStore() {
  const data = new Map<string, string>();
  const storage: MarkStorage = {
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
  return { data, storage };
}

function setup(gameId = "tic") {
  const clock = createFakeClock(1000);
  const store = fakeStore();
  const mark = createActiveMark(store.storage, clock, gameId);
  return { clock, store, mark, key: activeKey(gameId) };
}

describe("active mark", () => {
  test("the key is per game", () => {
    expect(activeKey("tic-tac-toe")).toBe("games:active:tic-tac-toe");
  });

  test("writes the time at once and about every minute", () => {
    const { clock, store, mark, key } = setup();
    mark.start();
    expect(store.data.get(key)).toBe("1000");
    clock.advance(MARK_INTERVAL_MS - 1);
    expect(store.data.get(key)).toBe("1000");
    clock.advance(1);
    expect(store.data.get(key)).toBe(String(1000 + MARK_INTERVAL_MS));
    clock.advance(MARK_INTERVAL_MS);
    expect(store.data.get(key)).toBe(String(1000 + 2 * MARK_INTERVAL_MS));
  });

  test("starting twice does not double the timer", () => {
    const { clock, store, key } = setup();
    let writes = 0;
    const counting: MarkStorage = {
      set: (k, v) => {
        writes++;
        store.storage.set(k, v);
      },
      remove: store.storage.remove,
    };
    const m = createActiveMark(counting, clock, "tic");
    m.start();
    m.start();
    clock.advance(MARK_INTERVAL_MS);
    expect(writes).toBe(2);
    m.stop();
    expect(store.data.has(key)).toBe(false);
  });

  test("touch writes now (page hidden or leaving), but only while started", () => {
    const { clock, store, mark, key } = setup();
    mark.touch();
    expect(store.data.has(key)).toBe(false);
    mark.start();
    clock.advance(5000);
    mark.touch();
    expect(store.data.get(key)).toBe("6000");
    mark.stop();
    mark.touch();
    expect(store.data.has(key)).toBe(false);
  });

  test("stop removes the mark and the timer, and is safe to repeat", () => {
    const { clock, store, mark, key } = setup();
    mark.start();
    mark.stop();
    expect(store.data.has(key)).toBe(false);
    clock.advance(10 * MARK_INTERVAL_MS);
    expect(store.data.has(key)).toBe(false);
    mark.stop();
  });

  test("can start again after a stop", () => {
    const { clock, store, mark, key } = setup();
    mark.start();
    mark.stop();
    clock.advance(3000);
    mark.start();
    expect(store.data.get(key)).toBe("4000");
  });

  test("another game's mark is left alone", () => {
    const { store, mark } = setup("tic");
    store.data.set(activeKey("other"), "1");
    mark.start();
    mark.stop();
    expect(store.data.get(activeKey("other"))).toBe("1");
  });
});

describe("2B design repro", () => {
  test("two tabs of one game share one active key", () => {
    // R3-M2: the mark has no room or tab identity, so tab B's stop erases tab A's live mark.
    const clock = createFakeClock(1000);
    const store = fakeStore(); // one browser's localStorage, shared by both tabs
    const tabA = createActiveMark(store.storage, clock, "mine-or-die"); // room ABCDEF
    const tabB = createActiveMark(store.storage, clock, "mine-or-die"); // room GHJKLM
    tabA.start();
    tabB.start();
    expect([...store.data.keys()]).toEqual(["games:active:mine-or-die"]);
    tabB.stop();
    // Tab A is still live, yet the key is gone until its next 60 s refresh or touch.
    expect(store.data.has(activeKey("mine-or-die"))).toBe(false);
    tabA.touch();
    expect(store.data.get(activeKey("mine-or-die"))).toBe("1000");
  });
});

describe("prepareReload", () => {
  test("forgets the remembered room and leaves every mark alone", () => {
    const local = fakeStore();
    local.data.set("games:last:tic", "ABCD");
    local.data.set("games:last:other", "WXYZ");
    local.data.set(activeKey("tic"), "123");
    local.data.set(activeKey("other"), "456");
    prepareReload("tic", local.storage);
    expect(local.data.has("games:last:tic")).toBe(false);
    expect(local.data.get("games:last:other")).toBe("WXYZ");
    // Another tab may be in a live room of the same game.
    expect(local.data.get(activeKey("tic"))).toBe("123");
    expect(local.data.get(activeKey("other"))).toBe("456");
  });
});

describe("safeStorage", () => {
  test("passes through to the storage", () => {
    const items = new Map<string, string>();
    const s = safeStorage(() => ({
      setItem: (k, v) => void items.set(k, v),
      removeItem: (k) => void items.delete(k),
    }));
    s.set("a", "1");
    expect(items.get("a")).toBe("1");
    s.remove("a");
    expect(items.has("a")).toBe(false);
  });

  test("tolerates storage that throws, on access and on use", () => {
    const broken = safeStorage(() => {
      throw new Error("denied");
    });
    expect(() => broken.set("a", "1")).not.toThrow();
    expect(() => broken.remove("a")).not.toThrow();
    const full = safeStorage(() => ({
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    }));
    expect(() => full.set("a", "1")).not.toThrow();
    expect(() => full.remove("a")).not.toThrow();
    // A controller on broken storage still runs.
    const clock = createFakeClock(0);
    const mark = createActiveMark(broken, clock, "tic");
    mark.start();
    clock.advance(MARK_INTERVAL_MS);
    expect(() => mark.stop()).not.toThrow();
  });
});
