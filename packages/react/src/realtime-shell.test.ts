import { createSession, defineGame } from "@games/game";
import { localTransport, memoryStorage, type TokenStorage, type Transport } from "@games/net";
import type { ServerMessage } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { expect, test } from "vitest";
import { createLeaver, finishLeave, isLeaving, leavingKey, seatKey } from "./leave";
import { minPlayersFor, playersNeeded, roundScreen, seatLayout, startLabel } from "./lobby";
import { createSoundStore, SOUND_KEY } from "./sound";

const GAME = "boxed-in";
const CODE = "ABCDEF";

const counter = defineGame<{ n: number }, { type: "add" }, { n: number }, Record<string, never>>({
  id: "leave-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 2,
  defaultConfig: {},
  setup: () => ({ n: 0 }),
  apply(state) {
    state.n += 1;
  },
  view: (state) => ({ n: state.n }),
  isOver: () => false,
});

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
/** A session double; `answer` is what the relay says to a Leave sent on its connection. */
const session = (status: string, answer: "ok" | "lost" = "ok") => {
  let destroyed = 0;
  return {
    getSnapshot: () => ({ status, code: CODE }),
    leaveConfirmed: () =>
      answer === "ok" ? Promise.resolve() : Promise.reject(new Error("link lost")),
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

test("a game's lobby hook sets the minimum and the Start label", () => {
  const lobby = { minPlayers: (c: { bots: boolean }) => (c.bots ? 1 : 2) };
  expect(minPlayersFor(2, undefined, { bots: true })).toBe(2);
  expect(minPlayersFor(2, lobby, { bots: true })).toBe(1);
  expect(minPlayersFor(2, lobby, { bots: false })).toBe(2);
  expect(minPlayersFor(2, lobby, null)).toBe(2);
  // Config not known yet: the larger of the definition's minimum and the hook for the default.
  expect(minPlayersFor(1, lobby, null, { bots: false })).toBe(2);
  expect(minPlayersFor(2, lobby, null, { bots: true })).toBe(2);
  expect(minPlayersFor(1, lobby, null, { bots: true })).toBe(1);
  expect(startLabel(1, 2)).toBe("Start (needs 2 players)");
  expect(startLabel(1, 1)).toBe("Start (needs 1 player)");
  expect(startLabel(0, 2)).toBe("Start");
});

test("a game that states its seats gets that many, compact above eight, never past maxPlayers", () => {
  expect(seatLayout(20, 3, { seats: 20 })).toEqual({ open: 17, compact: true });
  expect(seatLayout(20, 3, { seats: 10 })).toEqual({ open: 7, compact: true });
  expect(seatLayout(8, 3, { seats: 8 })).toEqual({ open: 5, compact: false });
  expect(seatLayout(4, 2, { seats: 20 })).toEqual({ open: 2, compact: false });
  expect(seatLayout(4, 6, { seats: 4 })).toEqual({ open: 0, compact: false });
});

test("a game that does not ask keeps the lobby it always had: at most six seats, never compact", () => {
  // The rule every lobby had before any game could change it.
  const before = (max: number, seated: number) => Math.max(0, Math.min(max, 6) - seated);
  for (const lobby of [undefined, {}]) {
    for (const max of [2, 4, 6, 8, 12, 20]) {
      for (let seated = 1; seated <= max; seated++) {
        expect(seatLayout(max, seated, lobby)).toEqual({
          open: before(max, seated),
          compact: false,
        });
      }
    }
  }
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
    session: session("connected", "lost"),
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

test("7: with storage blocked, leave still asks the relay on the working connection", async () => {
  const hub = new Hub({ clock: createFakeClock() });
  const transport = localTransport(hub);
  // Writes are discarded, like a browser that blocks storage.
  const blocked: TokenStorage = { get: () => null, set() {}, remove() {} };
  const owner = createSession(counter, { transport, clock: createFakeClock() });
  const guest = createSession(counter, { transport, clock: createFakeClock() });
  const code = await owner.create({ name: "Owner" });
  await guest.join(code, { name: "Guest" });
  const peers = () => hub.stats().peers;
  expect(peers()).toBe(2);
  const leaver = createLeaver({
    session: guest,
    storage: blocked,
    transport: () => transport,
    gameId: counter.id,
  });
  await expect(leaver.leave()).resolves.toBe("left");
  expect(peers()).toBe(1);
  owner.destroy();
});

test("7: with storage blocked and no answer, leave does not claim to be done", async () => {
  const blocked: TokenStorage = { get: () => null, set() {}, remove() {} };
  const relay = fakeRelay("ok");
  const leaver = createLeaver({
    session: session("connected", "lost"),
    storage: blocked,
    transport: () => relay.transport,
    gameId: GAME,
  });
  await expect(leaver.leave()).rejects.toThrow();
  expect(relay.opened).toHaveLength(0);
});

test("the sound switch is on by default and keeps its value", () => {
  const backing = new Map<string, string>();
  const area = () => ({
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => void backing.set(key, value),
  });
  const first = createSoundStore(area);
  expect(first.get()).toBe(true);
  let calls = 0;
  first.subscribe(() => calls++);
  first.set(false);
  expect(calls).toBe(1);
  expect(backing.get(SOUND_KEY)).toBe("0");
  // A fresh page reads the stored value.
  expect(createSoundStore(area).get()).toBe(false);
  backing.set(SOUND_KEY, "1");
  expect(createSoundStore(area).get()).toBe(true);
  // Blocked storage: on, and setting still works for the visit.
  const blocked = createSoundStore(() => {
    throw new Error("blocked");
  });
  expect(blocked.get()).toBe(true);
  blocked.set(false);
  expect(blocked.get()).toBe(false);
});
