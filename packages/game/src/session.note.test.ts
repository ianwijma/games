import { localTransport, memoryStorage } from "@games/net";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { CHAT, parseChatMessage } from "./chat";
import { createSessionCore, type DriverContext, type PlayDriver } from "./driver";
import { createSession, TEST_BUILD_VERSION } from "./session";
import { defineGame } from "./types";

function room() {
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const hub = new Hub({ clock });
  const transport = localTransport(hub, { defer: (f) => void queue.push(f) });
  const settle = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  const run = async <T>(p: Promise<T>) => {
    await settle();
    return p;
  };
  return { clock, transport, settle, run };
}

describe("host notes", () => {
  it("skip the chat budget, reach everyone and round-trip through parseChatMessage", async () => {
    const r = room();
    const game = { id: "fake", version: 1, minPlayers: 2, maxPlayers: 3, defaultConfig: {} };
    let ctx: DriverContext<null> | null = null;
    const driver: PlayDriver<null, null, Record<string, never>> = {
      mode: "realtime",
      maxPeers: (g) => g.maxPlayers,
      seatsAtStart: "connected",
      setup: () => null,
      isOver: () => false,
      view: () => null,
      live(c) {
        ctx = c;
        return {
          host: () => {},
          status: () => {},
          peer: () => {},
          message: () => {},
          committed: () => {},
          phase: () => {},
          save: () => null,
          snapshot: () => null,
          dispose: () => {},
        };
      },
    };
    const make = (live: boolean) =>
      createSessionCore<{ type: string }, null, null, Record<string, never>>({
        game,
        driver: live ? driver : { ...driver, live: undefined },
        transport: r.transport,
        storage: memoryStorage(),
        clock: r.clock,
        seed: 1,
        reconnect: { minMs: 1, maxMs: 1 },
      });
    const a = make(true);
    const code = await r.run(a.create({ name: "Ann" }));
    const b = make(false);
    await r.run(b.join(code, { name: "Bo" }));
    const boId = b.getSnapshot().me as string;
    const host = ctx as unknown as DriverContext<null>;

    const total = CHAT.burst * 3;
    for (let i = 0; i < total; i++) expect(host.note(boId, `Bo did thing ${i}`)).toBe(true);
    await r.settle();
    for (const s of [a, b]) {
      const lines = s.chat.getSnapshot();
      expect(lines).toHaveLength(total);
      expect(lines.every((m) => m.note === true && m.from === boId && m.name === "Bo")).toBe(true);
    }
    const first = b.chat.getSnapshot()[0];
    expect(parseChatMessage(JSON.parse(JSON.stringify(first)))).toEqual(first);
    // A plain message has no note flag.
    expect(
      parseChatMessage({ id: "1-1", from: "p", name: "P", text: "hi", at: 1 })?.note,
    ).toBeUndefined();
    // Not about someone in the room, or nothing to say: nothing is sent.
    expect(host.note("nobody", "hi")).toBe(false);
    expect(host.note(boId, "  ")).toBe(false);
    // A guest cannot post one: it has no live part, and its own chat still has its budget.
    expect(b.chat.send("hello")).toBe("sent");
  });
});

describe("test build", () => {
  const counter = defineGame<{ n: number }, { type: "inc" }, { n: number }, Record<string, never>>({
    id: "counter",
    version: 1,
    minPlayers: 2,
    maxPlayers: 3,
    defaultConfig: {},
    setup: () => ({ n: 0 }),
    apply(state) {
      state.n++;
    },
    view: (state) => ({ n: state.n }),
    isOver: () => false,
  });

  it("joins with the offset version, and refuses a room of the plain version", async () => {
    const r = room();
    const opts = (testBuild?: boolean) => ({
      transport: r.transport,
      storage: memoryStorage(),
      clock: r.clock,
      seed: 1,
      ...(testBuild && { testBuild }),
    });
    const plain = createSession(counter, opts());
    const code = await r.run(plain.create({ name: "Ann" }));
    const tester = createSession(counter, opts(true));
    // The relay itself refuses a version it does not host.
    const refused = tester.join(code, { name: "Bo" }).then(
      () => "joined",
      () => "refused",
    );
    await r.settle();
    expect(await refused).toBe("refused");
    expect(tester.getSnapshot().players).toHaveLength(0);

    const t1 = createSession(counter, opts(true));
    const testCode = await r.run(t1.create({ name: "Cy" }));
    const t2 = createSession(counter, opts(true));
    await r.run(t2.join(testCode, { name: "Di" }));
    expect(t2.getSnapshot().closed).toBeNull();
    expect(t2.getSnapshot().players).toHaveLength(2);
    // The plain page cannot join the test room either.
    const plain2 = createSession(counter, opts());
    const refused2 = plain2.join(testCode, { name: "Ed" }).then(
      () => "joined",
      () => "refused",
    );
    await r.settle();
    expect(await refused2).toBe("refused");
    expect(TEST_BUILD_VERSION).toBe(1_000_000);
  });
});
