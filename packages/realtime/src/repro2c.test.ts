/**
 * Reproductions for the open design findings of slice 2C (docs/mine-or-die/specs/2c-stream-scale.md).
 * They PASS on today's code and document today's hazardous behaviour; each is meant to be flipped
 * into a regression test once the finding is fixed.
 */
import { GameError } from "@games/game";
import { describe, expect, it } from "vitest";
import { createRealtimeTable } from "./testing";
import { defineRealtimeGame, MAX_AHEAD_TICKS } from "./types";

interface S {
  ticks: number;
}
type A = { type: "noop" };
type Ctl = { dx: number };

const game = defineRealtimeGame<S, Ctl, A, Record<string, never>, { t: number }, string>({
  id: "repro-2c",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  ownerWaitMs: () => 20_000,
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
  parseAction(raw) {
    if ((raw as A)?.type !== "noop") throw new GameError("bad action");
    return raw as A;
  },
  setup: () => ({ ticks: 0 }),
  createScratch: () => null,
  tick(state) {
    state.ticks++;
  },
  action() {},
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
});

describe("2C reproductions: retained worker", () => {
  it("repro R3-B4a: owner at the ahead limit drops and returns, the run restarts from the relay checkpoint (ticks roll back)", async () => {
    const t = await createRealtimeTable(game, { players: 3, seed: 3 });
    await t.start();
    await t.ticks(30);
    const release = t.holdConfirmations(); // the relay stores, the owner never hears
    const checkpoint = t.hostGame()?.tick as number;
    await t.advance(1500);
    const reached = t.hostGame()?.tick as number;
    // The simulation paused at the ahead limit, not at the checkpoint.
    expect(reached).toBeGreaterThan(checkpoint);
    expect(reached - checkpoint).toBeLessThanOrEqual(MAX_AHEAD_TICKS + 7);

    await t.disconnect(0);
    await t.reconnect(0);
    const afterReturn = t.hostGame()?.tick as number;
    // Today: the worker is ended and a new one starts from the relay's checkpoint. Ticks rolled back.
    expect(afterReturn).toBeLessThan(reached);
    await release();
  });
});
