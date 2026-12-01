import { localTransport, memoryStorage, RoomClient } from "@games/net";
import { createFakeClock, Hub } from "@games/relay-core";
import { describe, expect, it } from "vitest";
import { createSessionCore, type PlayDriver } from "./driver";
import type { Phase } from "./types";

interface Play {
  seats: string[];
  round: number;
}

describe("view messages", () => {
  it("1: a guest's view message never reaches the host's driver or snapshot", async () => {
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
    const phases: Phase[] = [];
    const driver: PlayDriver<Play, Play, Record<string, never>> = {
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
        phase: ({ phase }) => void phases.push(phase),
        save: () => null,
        snapshot: () => null,
        dispose: () => {},
      }),
    };
    const game = { id: "sender", version: 1, minPlayers: 2, maxPlayers: 4, defaultConfig: {} };
    const host = createSessionCore<{ type: string }, Play, Play, Record<string, never>>({
      game,
      driver,
      transport,
      storage: memoryStorage(),
      clock,
      seed: 1,
    });
    const code = host.create({ name: "Host" });
    await settle();
    const roomCode = await code;
    const attacker = new RoomClient({
      transport,
      game: game.id,
      gameVersion: 1,
      mode: "realtime",
      clock,
    });
    const joined = attacker.join(roomCode, { name: "Evil" });
    await settle();
    await joined;
    const lie = {
      k: "view",
      seq: 99_999,
      ack: 0,
      rej: [],
      v: { phase: "playing", players: [], ownerId: attacker.me, config: {}, game: null, round: 7 },
    };
    attacker.send("host", lie as never);
    await settle();
    expect(host.getSnapshot().phase).toBe("lobby");
    expect(host.getSnapshot().isOwner).toBe(true);
    expect(phases).not.toContain("playing");
    attacker.close();
    host.destroy();
  });
});
