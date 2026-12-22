/**
 * A full game that is dropped for its size (0C): the seat it was for is not `ready` (so a late-join
 * room sends it no snapshots), unless a later full game was sent to that seat since.
 */
import { describe, expect, it, vi } from "vitest";
import { createRealtimeTable, type RealtimeTable } from "./testing";
import { defineHostTools, defineRealtimeGame } from "./types";

interface S {
  ticks: number;
  pad?: string;
}
type A = { type: "noop" };
type Ctl = { dx: number };
type Cfg = Record<string, never>;
type Snap = { t: number };

/** Text that deflate cannot shrink below the full-game limit. */
function noise(length: number): string {
  let x = 4242;
  let out = "";
  for (let i = 0; i < length; i++) {
    x = (x * 16807) % 2147483647;
    out += String.fromCharCode(97 + (x % 26));
  }
  return out;
}

const game = defineRealtimeGame<S, Ctl, A, Cfg, Snap, string>({
  id: "full-size-test",
  version: 1,
  minPlayers: 2,
  maxPlayers: 3,
  defaultConfig: {},
  owner: "fixed",
  lateJoin: true,
  ownerWaitMs: () => 20_000,
  neutralControls: { dx: 0 },
  parseControls: (raw) => (typeof (raw as Ctl)?.dx === "number" ? (raw as Ctl) : null),
  parseAction: (raw) => raw as A,
  setup: () => ({ ticks: 0 }),
  createScratch: () => null,
  tick(state) {
    state.ticks++;
  },
  action() {},
  playerJoined() {},
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  predict: () => ({ x: 0, y: 0 }),
});

const tools = defineHostTools<S, string, null>({
  apply(state, _scratch, _actor, id) {
    if (id === "pad") state.pad = noise(80_000);
    else delete state.pad;
    return { note: null, resync: true };
  },
  tick() {},
});

type Table = RealtimeTable<S, Ctl, A, Cfg, Snap, string>;

/** Snapshots a guest has been sent so far. */
function counting(t: Table, player: number) {
  let n = 0;
  t.observe(({ direction, player: p, message }) => {
    const d = message.data as { k?: string } | null;
    if (direction === "down" && p === player && d?.k === "s") n++;
  });
  return () => n;
}

const make = () => createRealtimeTable(game, { players: 2, seed: 3, tools });

describe("a dropped full game", () => {
  it("leaves its seat not ready: the late-join room sends that seat no snapshots", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const t = await make();
      await t.start();
      const snapshots = counting(t, 1);
      await t.ticks(5);
      expect(snapshots()).toBeGreaterThan(0); // ready: it hears the game
      await t.tool(0, "pad"); // a resync of a state far over the full-game limit
      await t.ticks(1);
      const after = snapshots();
      await t.ticks(5);
      expect(errors.mock.calls.some((c) => String(c[0]).includes("full game"))).toBe(true);
      expect(snapshots()).toBe(after);
    } finally {
      errors.mockRestore();
    }
  });

  it("does not un-ready a seat that a later, good full game reached", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const t = await make();
      await t.start();
      const snapshots = counting(t, 1);
      // Two resyncs reach the page in one burst (the worker was held and wakes): the big one is
      // still packing when the small one is queued, so its drop is reported after the good one.
      t.freezeSimulation(0);
      const first = t.sessions[1]?.tool("pad") as Promise<unknown>;
      await t.advance(300); // the guest's call reaches the host page and waits for the worker
      const second = t.sessions[0]?.tool("unpad") as Promise<unknown>;
      await t.advance(10);
      await t.wakeSimulation(0);
      await t.ticks(2);
      expect(await Promise.all([first, second])).toEqual([
        { outcome: "accepted" },
        { outcome: "accepted" },
      ]);
      expect(errors.mock.calls.some((c) => String(c[0]).includes("full game"))).toBe(true);
      const after = snapshots();
      await t.ticks(5);
      expect(snapshots()).toBeGreaterThan(after);
    } finally {
      errors.mockRestore();
    }
  });
});
