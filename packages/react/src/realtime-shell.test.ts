import { memoryStorage, type Transport } from "@games/net";
import type { ServerMessage } from "@games/protocol";
import { expect, test } from "vitest";
import { createLeaver, finishLeave, isLeaving, leavingKey, seatKey } from "./leave";
import { playersNeeded, roundScreen } from "./lobby";
import { createSoundStore, SOUND_KEY } from "./sound";

const GAME = "boxed-in";
const CODE = "ABCDEF";

/** A relay that answers a resume with a welcome and a leave with `bye: left`, or drops the link. */
function fakeRelay(answer: "ok" | "lost") {
  const opened: string[] = [];
  const transport: Transport = {
    open(handlers) {
      opened.push("open");
      queueMicrotask(handlers.onOpen);
      return {
        send(message) {
          if (message.t === "resume") {
            const welcome = { t: "welcome", you: "p1", token: "t", room: {}, now: 0 };
            queueMicrotask(() => handlers.onMessage(welcome as unknown as ServerMessage));
          } else if (message.t === "leave") {
            queueMicrotask(() =>
              answer === "ok"
                ? handlers.onMessage({ t: "bye", reason: "left" })
                : handlers.onClose(),
            );
          }
        },
        close() {},
      };
    },
  };
  return { transport, opened };
}

const seated = () => {
  const storage = memoryStorage();
  storage.set(seatKey(GAME, CODE), "token");
  return storage;
};
const session = (status: string) => {
  let destroyed = 0;
  return {
    getSnapshot: () => ({ status, code: CODE }),
    destroy: () => void destroyed++,
    destroyedCount: () => destroyed,
  };
};

test("Start needs 2 connected players; a turn game counts everyone", () => {
  const away = { connected: false };
  const here = { connected: true };
  expect(playersNeeded([here, away], 2, true)).toBe(1);
  expect(playersNeeded([here, here], 2, true)).toBe(0);
  expect(playersNeeded([here, away], 2, false)).toBe(0);
});

test("a seat that is not in the running round waits; at results everyone sees the board", () => {
  expect(roundScreen("playing", { seat: null })).toBe("waiting");
  expect(roundScreen("playing", { seat: 3 })).toBe("board");
  expect(roundScreen("ended", { seat: null })).toBe("board");
  expect(roundScreen("playing", null)).toBe("loading");
});

test("leave while connected is done only after the relay said so", async () => {
  const storage = seated();
  const relay = fakeRelay("ok");
  const s = session("connected");
  const leaver = createLeaver({
    session: s,
    storage,
    transport: () => relay.transport,
    gameId: GAME,
  });
  await expect(leaver.leave()).resolves.toBe("left");
  expect(storage.get(seatKey(GAME, CODE))).toBeNull();
  expect(isLeaving(storage, GAME, CODE)).toBe(false);
  expect(s.destroyedCount()).toBe(1);
});

test("leave while reconnecting closes for now and keeps the seat", async () => {
  const storage = seated();
  const relay = fakeRelay("ok");
  const leaver = createLeaver({
    session: session("reconnecting"),
    storage,
    transport: () => relay.transport,
    gameId: GAME,
  });
  await expect(leaver.leave()).resolves.toBe("paused");
  expect(storage.get(seatKey(GAME, CODE))).toBe("token");
  expect(isLeaving(storage, GAME, CODE)).toBe(false);
  expect(relay.opened).toHaveLength(0);
});

test("a leave whose answer was lost is finished on the next resume", async () => {
  const storage = seated();
  const lost = fakeRelay("lost");
  const leaver = createLeaver({
    session: session("connected"),
    storage,
    transport: () => lost.transport,
    gameId: GAME,
  });
  await expect(leaver.leave()).rejects.toThrow();
  // The seat and the mark both stay, so nothing looks finished.
  expect(storage.get(seatKey(GAME, CODE))).toBe("token");
  expect(storage.get(leavingKey(GAME, CODE))).toBe("1");

  const ok = fakeRelay("ok");
  await finishLeave({ transport: ok.transport, storage, gameId: GAME, code: CODE });
  expect(storage.get(seatKey(GAME, CODE))).toBeNull();
  expect(isLeaving(storage, GAME, CODE)).toBe(false);
});

test("the sound switch is off by default and keeps its value", () => {
  const backing = new Map<string, string>();
  const area = () => ({
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => void backing.set(key, value),
  });
  const first = createSoundStore(area);
  expect(first.get()).toBe(false);
  let calls = 0;
  first.subscribe(() => calls++);
  first.set(true);
  expect(calls).toBe(1);
  expect(backing.get(SOUND_KEY)).toBe("1");
  // A fresh page reads the stored value.
  expect(createSoundStore(area).get()).toBe(true);
  // Blocked storage: off, and setting still works for the visit.
  const blocked = createSoundStore(() => {
    throw new Error("blocked");
  });
  expect(blocked.get()).toBe(false);
  blocked.set(true);
  expect(blocked.get()).toBe(true);
});
