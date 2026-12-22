import { createFakeClock } from "@games/relay-core";
import { describe, expect, test } from "vitest";
import {
  activeKey,
  createActiveMark,
  MARK_HOLD_MS,
  MARK_INTERVAL_MS,
  type MarkStorage,
  prepareReload,
  readWorldId,
  safeStorage,
  seatGone,
  sweepRoomMarks,
  worldKey,
} from "./room-mark";

describe("seatGone: which close takes the world key along (2B)", () => {
  test.each([
    ["left", true, true],
    ["kicked", true, true],
    ["room-closed", true, true],
    ["replaced", true, false],
    ["outdated", true, false],
    ["game-mismatch", true, false],
    ["error", true, false],
    ["resume-failed", true, false],
    ["resume-failed", false, true],
    ["outdated", false, true],
  ])("%s, token on file %s: seat gone %s", (reason, token, gone) => {
    expect(seatGone({ reason }, token)).toBe(gone);
  });

  test("no close: gone only when the token is", () => {
    expect(seatGone(null, true)).toBe(false);
    expect(seatGone(null, false)).toBe(true);
  });

  test("a mark with a null world id removes the room's world key", () => {
    const data = new Map<string, string>([[worldKey("toy", "ABC234"), "w-old"]]);
    const storage: MarkStorage = {
      set: (k, v) => void data.set(k, v),
      remove: (k) => void data.delete(k),
      get: (k) => data.get(k) ?? null,
      keys: () => [...data.keys()],
    };
    const clock = createFakeClock();
    const mark = createActiveMark(storage, clock, "toy", "ABC234", { worldId: null });
    mark.start();
    expect(data.has(worldKey("toy", "ABC234"))).toBe(false);
    mark.stop();
  });
});

function fakeStore() {
  const data = new Map<string, string>();
  const storage: MarkStorage = {
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
    get: (k) => data.get(k) ?? null,
    keys: () => [...data.keys()],
  };
  return { data, storage };
}

function setup(gameId = "tic", code = "ABCDEF") {
  const clock = createFakeClock(1000);
  const store = fakeStore();
  const mark = createActiveMark(store.storage, clock, gameId, code);
  return { clock, store, mark, key: activeKey(gameId, code) };
}

describe("active mark", () => {
  test("the key is per game and per room", () => {
    expect(activeKey("tic-tac-toe", "abcdef")).toBe("games:active:tic-tac-toe:ABCDEF");
    expect(worldKey("mine-or-die", "abcdef")).toBe("games:world:mine-or-die:ABCDEF");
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
      get: store.storage.get,
      keys: store.storage.keys,
    };
    const m = createActiveMark(counting, clock, "tic", "ABCDEF");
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
    store.data.set(activeKey("other", "ABCDEF"), "1");
    mark.start();
    mark.stop();
    expect(store.data.get(activeKey("other", "ABCDEF"))).toBe("1");
  });
});

describe("room marks per room (2B, R3-M2)", () => {
  test("two tabs of one game in two rooms keep one active key each", () => {
    // Was the 2B design repro "two tabs of one game share one active key": the fact it pinned
    // (one key per game, so tab B's stop erased tab A's live mark) is gone from 2B on.
    const clock = createFakeClock(1000);
    const store = fakeStore(); // one browser's localStorage, shared by both tabs
    const tabA = createActiveMark(store.storage, clock, "mine-or-die", "ABCDEF");
    const tabB = createActiveMark(store.storage, clock, "mine-or-die", "GHJKLM");
    tabA.start();
    tabB.start();
    expect([...store.data.keys()].sort()).toEqual([
      "games:active:mine-or-die:ABCDEF",
      "games:active:mine-or-die:GHJKLM",
    ]);
    tabB.stop();
    // Tab A's mark is untouched, with no refresh needed.
    expect(store.data.get(activeKey("mine-or-die", "ABCDEF"))).toBe("1000");
    expect(store.data.has(activeKey("mine-or-die", "GHJKLM"))).toBe(false);
  });

  test("the world key is written with the mark; only a room that is really over removes it", () => {
    const clock = createFakeClock(1000);
    const store = fakeStore();
    const mark = createActiveMark(store.storage, clock, "mine-or-die", "ABCDEF", {
      worldId: "w-1",
    });
    mark.start();
    expect(store.data.get(worldKey("mine-or-die", "ABCDEF"))).toBe("w-1");
    mark.stop({ roomOver: true });
    expect(store.data.size).toBe(0);
  });

  test("a stop that is not the end of the room (unmount, close for now) keeps the world key", () => {
    const clock = createFakeClock(1000);
    const store = fakeStore();
    const mark = createActiveMark(store.storage, clock, "mine-or-die", "ABCDEF", {
      worldId: "w-1",
    });
    mark.start();
    mark.stop();
    expect(store.data.has(activeKey("mine-or-die", "ABCDEF"))).toBe(false);
    expect(store.data.get(worldKey("mine-or-die", "ABCDEF"))).toBe("w-1");
  });

  test("a legacy per-game key is never written and never removed", () => {
    const { store, mark } = setup("mine-or-die");
    store.data.set("games:active:mine-or-die", "999");
    mark.start();
    expect(store.data.get("games:active:mine-or-die")).toBe("999");
    mark.stop();
    expect(store.data.get("games:active:mine-or-die")).toBe("999");
  });

  test("the world key binds only for the fixed owner of the same code", () => {
    const { storage: store } = fakeStore();
    store.set(worldKey("mine-or-die", "ABCDEF"), "w-1");
    expect(readWorldId(store, "mine-or-die", "abcdef", true)).toBe("w-1");
    expect(readWorldId(store, "mine-or-die", "GHJKLM", true)).toBeNull();
    expect(readWorldId(store, "mine-or-die", "ABCDEF", false)).toBeNull();
  });

  describe("sweep", () => {
    const NOW = 10 * MARK_HOLD_MS;
    const seat = (gameId: string, code: string) => `games:seat:${gameId}:${code}`;

    test("removes marks and world keys whose code has no seat token", () => {
      const { data, storage } = fakeStore();
      data.set(activeKey("mine-or-die", "OLDONE"), String(NOW));
      data.set(worldKey("mine-or-die", "OLDONE"), "w-old");
      data.set(activeKey("mine-or-die", "LIVEON"), String(NOW));
      data.set(worldKey("mine-or-die", "LIVEON"), "w-live");
      data.set(seat("mine-or-die", "LIVEON"), "token");
      sweepRoomMarks(storage, "mine-or-die", { now: NOW, keep: "NEWONE" });
      expect([...data.keys()].sort()).toEqual(
        [
          activeKey("mine-or-die", "LIVEON"),
          worldKey("mine-or-die", "LIVEON"),
          seat("mine-or-die", "LIVEON"),
        ].sort(),
      );
    });

    test("room A closed for now, room B opened: A's world key survives the sweep and restore finds it", () => {
      const clock = createFakeClock(1000);
      const { data, storage } = fakeStore();
      data.set(seat("mine-or-die", "AAAAAA"), "token");
      const a = createActiveMark(storage, clock, "mine-or-die", "AAAAAA", { worldId: "w-a" });
      a.start();
      a.stop(); // Close for now: unmount, not the end of the room
      // Room B is opened: its page sweeps, then writes its own mark.
      sweepRoomMarks(storage, "mine-or-die", { now: NOW + 10 * MARK_HOLD_MS, keep: "BBBBBB" });
      expect(readWorldId(storage, "mine-or-die", "AAAAAA", true)).toBe("w-a");
    });

    test("a stale or missing active key does not take a seated room's world key", () => {
      const { data, storage } = fakeStore();
      for (const code of ["GONEXX", "OLDXXX"]) {
        data.set(seat("mine-or-die", code), "token");
        data.set(worldKey("mine-or-die", code), `w-${code}`);
      }
      data.set(activeKey("mine-or-die", "OLDXXX"), String(NOW - MARK_HOLD_MS - 1));
      sweepRoomMarks(storage, "mine-or-die", { now: NOW });
      expect(data.has(worldKey("mine-or-die", "GONEXX"))).toBe(true);
      expect(data.has(worldKey("mine-or-die", "OLDXXX"))).toBe(true);
      // A stale but seated active key is left to expire in the updater, as today.
      expect(data.has(activeKey("mine-or-die", "OLDXXX"))).toBe(true);
    });

    test("leaves the room being opened, other games and the legacy key alone", () => {
      const { data, storage } = fakeStore();
      data.set(activeKey("mine-or-die", "NEWONE"), String(NOW));
      data.set(worldKey("mine-or-die", "NEWONE"), "w-new");
      data.set(activeKey("other", "ZZZZZZ"), String(NOW));
      data.set(worldKey("other", "ZZZZZZ"), "w-other");
      data.set("games:active:mine-or-die", "123");
      sweepRoomMarks(storage, "mine-or-die", { now: NOW, keep: "newone" });
      expect(data.size).toBe(5);
    });
  });
});

describe("prepareReload", () => {
  test("forgets the remembered room and leaves every mark alone", () => {
    const local = fakeStore();
    local.data.set("games:last:tic", "ABCD");
    local.data.set("games:last:other", "WXYZ");
    local.data.set(activeKey("tic", "ABCD"), "123");
    local.data.set(activeKey("other", "WXYZ"), "456");
    prepareReload("tic", local.storage);
    expect(local.data.has("games:last:tic")).toBe(false);
    expect(local.data.get("games:last:other")).toBe("WXYZ");
    // Another tab may be in a live room of the same game.
    expect(local.data.get(activeKey("tic", "ABCD"))).toBe("123");
    expect(local.data.get(activeKey("other", "WXYZ"))).toBe("456");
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
    const mark = createActiveMark(broken, clock, "tic", "ABCDEF");
    mark.start();
    clock.advance(MARK_INTERVAL_MS);
    expect(() => mark.stop()).not.toThrow();
  });
});
