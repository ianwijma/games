/**
 * 2B (d123): `create` and `join` can carry the peer's `meta` (the shell sends `{ device }`). Without
 * it nothing changes: the join message has no `meta` key.
 */
import { localTransport, memoryStorage } from "@games/net";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSession } from "./session";
import { defineGame } from "./types";

const game = defineGame<{ n: number }, { type: "inc" }, { n: number }, Record<string, never>>({
  id: "meta-join",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  setup: () => ({ n: 0 }),
  apply(state) {
    state.n++;
  },
  view: (state) => ({ n: state.n }),
  isOver: () => false,
});

async function room(options: { create?: unknown; join?: unknown }) {
  const clock = createFakeClock();
  const queue: (() => void)[] = [];
  const hub = new Hub({ clock });
  const transport = localTransport(hub, { defer: (fn) => void queue.push(fn) });
  const settle = async () => {
    for (let idle = 0; idle < 3; ) {
      if (queue.length > 0) {
        idle = 0;
        while (queue.length > 0) queue.shift()?.();
      } else idle++;
      await Promise.resolve();
    }
  };
  const make = () => createSession(game, { transport, storage: memoryStorage(), clock });
  const a = make();
  const b = make();
  const created = a.create({
    name: "Ann",
    ...(options.create !== undefined && { meta: options.create as never }),
  });
  await settle();
  const code = await created;
  const joined = b.join(code, {
    name: "Bob",
    ...(options.join !== undefined && { meta: options.join as never }),
  });
  await settle();
  await joined;
  const peers = (hub.snapshot().rooms[0]?.seats ?? []).map((s) => s.info) as {
    name: string;
    meta?: unknown;
  }[];
  return { peers, a, b };
}

describe("peer meta on create and join (d123)", () => {
  it("is stored on the peer for both", async () => {
    const { peers } = await room({ create: { device: "d-ann" }, join: { device: "d-bob" } });
    expect(peers.find((p) => p.name === "Ann")?.meta).toEqual({ device: "d-ann" });
    expect(peers.find((p) => p.name === "Bob")?.meta).toEqual({ device: "d-bob" });
  });

  it("without it there is no meta key", async () => {
    const { peers } = await room({});
    for (const peer of peers) expect("meta" in peer).toBe(false);
  });

  it("the snapshot's players carry a sane device id, others none", async () => {
    const { a, b } = await room({ create: { device: "d-ann" }, join: { device: 7 } });
    const players = a.getSnapshot().players;
    expect(players.find((p) => p.name === "Ann")?.device).toBe("d-ann");
    const bob = players.find((p) => p.name === "Bob");
    expect(bob && "device" in bob).toBe(false);
    // Every device sees the same ids.
    expect(b.getSnapshot().players.find((p) => p.name === "Ann")?.device).toBe("d-ann");
    const none = await room({});
    for (const p of none.a.getSnapshot().players) expect("device" in p).toBe(false);
  });
});
