/**
 * 2B (d123): a new world records each seat's device (`PeerInfo.meta.device`), so the first Continue
 * of the world can suggest "Last time this device played (character)". Through the whole runtime.
 */
import { createRealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { joinOptions, shelve } from "./characters";
import { game } from "./game";
import { tools } from "./tools/host";

const DEVICES = ["dev-ann", "dev-bo"];

describe("a new world records the devices", () => {
  it("each seat's save holds its device as lastDevice, and Continue suggests that character", async () => {
    const t = await createRealtimeTable(game, {
      players: 2,
      tools,
      meta: (i) => ({ device: DEVICES[i] as string }),
    });
    await t.run(t.sessions[0]?.configure({ seed: 21 }) as Promise<void>);
    await t.start();
    const state = t.hostGame()?.game;
    if (!state) throw new Error("no round");
    for (const [i, seat] of state.seats.entries()) {
      expect(state.plays[seat]?.device).toBe(DEVICES[i]);
      expect(shelve(state, seat)?.lastDevice).toBe(DEVICES[i]);
    }
    // The second seat leaves: its character stays, and its device is offered that character.
    const [, bo] = state.seats;
    const ch = shelve(state, bo as string);
    if (!ch) throw new Error("no character");
    state.characters[ch.id] = ch;
    expect(joinOptions(state, "p9", "dev-bo").suggested).toBe(ch.id);
    expect(joinOptions(state, "p9", "dev-ann").suggested).toBeNull();
  });
});
