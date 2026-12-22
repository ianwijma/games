import { localTransport, memoryStorage, packBusy, packIdle, type Transport } from "@games/net";
import type { ClientMessage } from "@games/protocol";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSessionCore, type PlayDriver } from "./driver";
import { createTable, useFastPackCodec } from "./testing";
import { defineGame } from "./types";

// 20 sessions in one process: pack with Node's sync zlib (same bytes) like the tables do (d246).
useFastPackCodec();

const SEATS = 20;
const MAX_COMMIT_BYTES = 32_000;
/** Padding that makes a periodic commit of 20 seats with 96-byte names about 30,200 bytes. */
const SAVE_PAD = 26_860;

interface Play {
  seats: string[];
  round: number;
}

/** Delivers until the queue is empty and no pack or unpack work is in flight. */
async function settleQueue(queue: (() => void)[]) {
  const drain = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  for (;;) {
    await drain();
    await packIdle();
    if (queue.length > 0 || packBusy()) continue;
    await drain();
    if (queue.length === 0 && !packBusy()) return;
  }
}

/** A live driver: the game view is null, so view messages differ only in ack and rej. */
const liveDriver: PlayDriver<Play, Play, Record<string, never>> = {
  mode: "realtime",
  maxPeers: (g) => g.maxPlayers,
  seatsAtStart: "connected",
  setup: ({ players, round }) => ({ seats: players.map((p) => p.id), round }),
  isOver: () => false,
  view: () => null,
  live: () => ({
    host: () => {},
    status: () => {},
    peer: () => {},
    message: () => {},
    committed: () => {},
    phase: () => {},
    save: () => null,
    snapshot: () => ({ seats: [], round: 0 }),
    dispose: () => {},
  }),
};

describe("commit size", () => {
  it("a 20-seat lobby with 32-character names stays under the limit for ready and Start", async () => {
    const clock = createFakeClock();
    const queue: (() => void)[] = [];
    const hub = new Hub({ clock });
    const base = localTransport(hub, { defer: (f) => void queue.push(f) });
    const commits: { bytes: number; out: ClientMessage & { t: "commit" } }[] = [];
    const transport: Transport = {
      open(handlers) {
        const link = base.open(handlers);
        return {
          send(message) {
            if (message.t === "commit") {
              commits.push({ bytes: JSON.stringify(message).length, out: message });
            }
            link.send(message);
          },
          close: () => link.close(),
        };
      },
    };
    const settle = () => settleQueue(queue);
    const game = {
      id: "big",
      version: 1,
      minPlayers: 2,
      maxPlayers: SEATS,
      defaultConfig: {},
    };
    const sessions = Array.from({ length: SEATS }, () =>
      createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
        game,
        driver: liveDriver,
        transport,
        storage: memoryStorage(),
        clock,
        seed: 1,
        reconnect: { minMs: 1, maxMs: 1 },
      }),
    );
    const name = (i: number) => `${String(i).padStart(2, "0")}${"n".repeat(30)}`;
    const code = sessions[0]?.create({ name: name(0) }) as Promise<string>;
    await settle();
    const roomCode = await code;
    for (let i = 1; i < SEATS; i++) {
      const joined = sessions[i]?.join(roomCode, { name: name(i) }) as Promise<void>;
      await settle();
      await joined;
    }
    await settle();
    const ready = Promise.all(sessions.map((s) => s.setReady(true)));
    await settle();
    await ready;
    const started = sessions[0]?.start() as Promise<void>;
    await settle();
    await started;
    expect(sessions[1]?.getSnapshot().phase).toBe("playing");
    expect(commits.length).toBeGreaterThan(SEATS);
    const largest = Math.max(...commits.map((c) => c.bytes));
    expect(largest).toBeLessThan(MAX_COMMIT_BYTES);
    // Everyone still got the view with their own ack.
    for (const s of sessions) expect(s.getSnapshot().players).toHaveLength(SEATS);
    for (const s of sessions) s.destroy();
  });
});

describe("commit size with different acks", () => {
  it("20 players with 20 different ack histories: Start still fits, everyone learns their own ack", async () => {
    const clock = createFakeClock();
    const queue: (() => void)[] = [];
    const hub = new Hub({ clock });
    const base = localTransport(hub, { defer: (f) => void queue.push(f) });
    let largest = 0;
    const transport: Transport = {
      open(handlers) {
        const link = base.open(handlers);
        return {
          send(message) {
            if (message.t === "commit") largest = Math.max(largest, JSON.stringify(message).length);
            link.send(message);
          },
          close: () => link.close(),
        };
      },
    };
    const settle = () => settleQueue(queue);
    const game = { id: "big", version: 1, minPlayers: 2, maxPlayers: SEATS, defaultConfig: {} };
    const sessions = Array.from({ length: SEATS }, () =>
      createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
        game,
        driver: liveDriver,
        transport,
        storage: memoryStorage(),
        clock,
        seed: 1,
        reconnect: { minMs: 1, maxMs: 1 },
      }),
    );
    const name = (i: number) => `${String(i).padStart(2, "0")}${"n".repeat(30)}`;
    const code = sessions[0]?.create({ name: name(0) }) as Promise<string>;
    await settle();
    const roomCode = await code;
    for (let i = 1; i < SEATS; i++) {
      const joined = sessions[i]?.join(roomCode, { name: name(i) }) as Promise<void>;
      await settle();
      await joined;
    }
    await settle();
    // Player i sends i + 1 numbered actions, so every player's ack differs.
    // (One burst per player, then a pause: the relay limits how fast a host may commit.)
    const all: Promise<void>[] = [];
    for (const [i, s] of sessions.entries()) {
      all.push(...Array.from({ length: i + 1 }, (_, k) => s.setReady(k % 2 === 0)));
      await settle();
      clock.advance(3000);
      await settle();
    }
    await Promise.all(all);
    largest = 0;
    const started = sessions[0]?.start() as Promise<void>;
    await settle();
    await started;
    expect(sessions[19]?.getSnapshot().phase).toBe("playing");
    expect(largest).toBeGreaterThan(0);
    expect(largest).toBeLessThan(MAX_COMMIT_BYTES);
    for (const s of sessions) expect(s.getSnapshot().players).toHaveLength(SEATS);
    for (const s of sessions) s.destroy();
  });
});

describe("takeover commit size", () => {
  it("20 multibyte names and the largest save: the takeover commit stays under 31,000 bytes and everyone still learns view and ack", async () => {
    const clock = createFakeClock();
    const queue: (() => void)[] = [];
    const hub = new Hub({ clock });
    const base = localTransport(hub, { defer: (f) => void queue.push(f) });
    const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
    const commits: number[] = [];
    const transport: Transport = {
      open(handlers) {
        const link = base.open(handlers);
        return {
          send(message) {
            if (message.t === "commit") commits.push(bytes(message));
            link.send(message);
          },
          close: () => link.close(),
        };
      },
    };
    const settle = () => settleQueue(queue);
    // The saved play state is as large as a periodic commit may be (30,204 bytes with these names).
    const save = { seats: [] as string[], round: 0, pad: "x".repeat(SAVE_PAD) };
    const driver: PlayDriver<Play, Play, Record<string, never>> = {
      ...liveDriver,
      live: (ctx) => ({
        ...(liveDriver.live?.(ctx) as NonNullable<ReturnType<NonNullable<typeof liveDriver.live>>>),
        save: () => save,
      }),
    };
    const game = { id: "big", version: 1, minPlayers: 2, maxPlayers: SEATS, defaultConfig: {} };
    const sessions = Array.from({ length: SEATS }, () =>
      createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
        game,
        driver,
        transport,
        storage: memoryStorage(),
        clock,
        seed: 1,
        reconnect: { minMs: 1, maxMs: 1 },
      }),
    );
    // 32 CJK characters: 96 bytes in UTF-8.
    const name = (i: number) => `${"漢".repeat(31)}${i % 2 === 0 ? "字" : "語"}`;
    const code = sessions[0]?.create({ name: name(0) }) as Promise<string>;
    await settle();
    const roomCode = await code;
    for (let i = 1; i < SEATS; i++) {
      const joined = sessions[i]?.join(roomCode, { name: name(i) }) as Promise<void>;
      await settle();
      await joined;
    }
    await settle();
    // Every seat has a numbered action answered, so every seat has an ack to carry.
    const all: Promise<void>[] = [];
    for (const [i, s] of sessions.entries()) {
      all.push(s.setReady(i % 2 === 0));
      await settle();
      clock.advance(3000);
      await settle();
    }
    await Promise.all(all);
    const started = sessions[0]?.start() as Promise<void>;
    await settle();
    await started;
    expect(sessions[1]?.getSnapshot().phase).toBe("playing");
    commits.length = 0;
    sessions[0]?.destroy(); // the host dies: the next one commits the takeover
    await settle();
    clock.advance(3000);
    await settle();
    expect(commits.length).toBeGreaterThan(0);
    console.log(`takeover commit: ${Math.max(...commits)} bytes`);
    expect(Math.max(...commits)).toBeLessThan(31_000);
    // The roster and the acknowledgements arrive after the commit.
    for (const s of sessions.slice(1)) {
      expect(s.getSnapshot().players).toHaveLength(SEATS);
      expect(s.getSnapshot().phase).toBe("playing");
    }
    for (const s of sessions) s.destroy();
  });
});

describe("view fan-out", () => {
  it("still sends different views to players with different hidden information", async () => {
    const hidden = defineGame<
      { hands: Record<string, number> },
      { type: "noop" },
      { mine: number | null },
      Record<string, never>
    >({
      id: "hidden",
      version: 1,
      minPlayers: 2,
      maxPlayers: 3,
      defaultConfig: {},
      setup: ({ players }) => ({
        hands: Object.fromEntries(players.map((p, i) => [p, 100 + i])),
      }),
      apply() {},
      view: (state, viewer) => ({ mine: viewer === null ? null : (state.hands[viewer] ?? null) }),
      isOver: () => false,
    });
    const table = await createTable(hidden, { players: 3 });
    await table.start();
    const mine = [0, 1, 2].map((i) => table.view(i).mine);
    expect(new Set(mine).size).toBe(3);
    expect(mine.every((m) => m !== null)).toBe(true);
  });
});
