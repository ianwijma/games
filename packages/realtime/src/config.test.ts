/**
 * A real-time room sends each player's answer apart from the view, and first. An owner who is not
 * the host must not see its old settings in between.
 */
import { describe, expect, it } from "vitest";
import { createRealtimeTable } from "./testing";
import { defineRealtimeGame } from "./types";

interface Config {
  n?: number;
}

const game = defineRealtimeGame<
  { done: boolean },
  { dx: number },
  { type: "go" },
  Config,
  null,
  { type: "none" },
  null
>({
  id: "config-toy",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  neutralControls: { dx: 0 },
  setup: () => ({ done: false }),
  createScratch: () => null,
  tick: () => {},
  action: () => {},
  playerGone: () => {},
  result: () => null,
  snapshot: () => null,
  applyEvent: () => {},
});

describe("settings of an owner who is not the host", () => {
  it("never shows the old value between the host's answer and its view", async () => {
    const table = await createRealtimeTable(game, { players: 2 });
    await table.disconnect(0);
    await table.reconnect(0);
    const owner = table.sessions[0];
    if (!owner) throw new Error("no owner");
    expect(owner.getSnapshot()).toMatchObject({ isOwner: true, isHost: false });
    const seen: (number | undefined)[] = [];
    owner.subscribe(() => seen.push((owner.getSnapshot().config as Config).n));
    await table.run(owner.configure({ n: 1 }));
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.filter((n) => n !== 1)).toEqual([]);
    expect(table.sessions[1]?.getSnapshot().config).toEqual({ n: 1 });
  });
});
