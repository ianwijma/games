// @vitest-environment node
/**
 * Test tools in an imported world: a world saved by a tools build, exported to a file, imported
 * through the real import path (`importWorld`: gunzip, parse, `loadSave`, store) and started with
 * `fromSave` keeps the tools working in a tools build and has them off without tool code.
 */
import "fake-indexeddb/auto";
import { GameError } from "@games/game";
import {
  defineHostTools,
  defineRealtimeGame,
  type RealtimeCapture,
  type RealtimeSessionOptions,
} from "@games/realtime";
import { createRealtimeTable } from "@games/realtime/testing";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";
import { exportEnvelope, importWorld } from "./save-file";
import { type AnySaveGame, createSaveStore } from "./save-store";
import { createFakeLocks } from "./save-test-util";

interface S {
  ticks: number;
  total: number;
}
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const game = defineRealtimeGame<
  S,
  { dx: number },
  { type: "noop" },
  Record<string, never>,
  { t: number },
  string
>({
  id: "import-tools",
  version: 1,
  minPlayers: 2,
  maxPlayers: 4,
  defaultConfig: {},
  owner: "fixed",
  ownerWaitMs: () => 20_000,
  neutralControls: { dx: 0 },
  parseControls: () => ({ dx: 0 }),
  parseAction(raw) {
    if ((raw as { type?: string })?.type === "noop") return { type: "noop" };
    throw new GameError("bad action");
  },
  setup: () => ({ ticks: 0, total: 0 }),
  createScratch: () => null,
  tick(state) {
    state.ticks++;
  },
  action() {},
  playerGone() {},
  result: () => null,
  snapshot: (state) => ({ t: state.ticks }),
  applyEvent() {},
  saves: {
    toSave: (s) => ({ ticks: s.ticks, total: s.total }),
    fromSave(data) {
      if (!isRecord(data) || typeof data.ticks !== "number" || typeof data.total !== "number") {
        throw new Error("bad save");
      }
      return { ticks: data.ticks, total: data.total };
    },
    meta: (s) => ({ day: s.ticks, money: s.total, players: [] }),
    checkKept: () => true,
  },
});

const tools = defineHostTools<S, string, null>({
  apply(state, _scratch, _actor, id, args) {
    if (id !== "give") throw new GameError("Unknown tool");
    state.total += (args as { v: number }).v;
    return { note: null };
  },
});

const make = (options: Partial<RealtimeSessionOptions>, withTools: boolean) =>
  createRealtimeTable(game, {
    players: 3,
    seed: 4,
    ...(withTools && { tools }),
    sessionOptions: (i) => (i === 0 ? options : {}),
  });

describe("an imported world and the test tools", () => {
  test("a tools build keeps the tools working, a build without them has them off", async () => {
    // A tools world, saved and exported.
    const a = await make({}, true);
    await a.start();
    await a.ticks(40);
    expect(await a.tool(0, "give", { v: 1 })).toEqual({ outcome: "accepted" });
    const cap = (await a.run(
      a.sessions[0]?.capture({ pause: false, kind: "linkLost" }) as Promise<RealtimeCapture<S>>,
    )) as RealtimeCapture<S>;
    const envelope = cap.toEnvelope({
      worldId: "w1",
      name: "Imported",
      createdAt: 1,
      savedAt: 2,
      revision: 1,
    });
    const file = await exportEnvelope(envelope);

    // The real import path into a fresh store.
    const store = createSaveStore({
      idb: new IDBFactory(),
      locks: createFakeLocks(),
      storage: null,
    });
    const imported = await importWorld(store, game as unknown as AnySaveGame, file.bytes, {
      newWorldId: () => "w-imported",
    });
    if (!imported.ok) throw new Error(imported.message);
    expect(imported.envelope.worldId).toBe("w-imported");

    // Continue from the imported copy in a tools build.
    const on = await make({ fromSave: imported.envelope }, true);
    await on.start();
    await on.ticks(10);
    expect(on.hostGame()?.tools).toBe(true);
    expect(await on.tool(0, "give", { v: 5 })).toEqual({ outcome: "accepted" });
    expect(await on.tool(1, "give", { v: 5 })).toEqual({ outcome: "accepted" });

    // The same file in a build without tool code: off, for the owner and for a guest.
    const off = await make({ fromSave: imported.envelope }, false);
    await off.start();
    await off.ticks(10);
    expect(off.hostGame()?.tools).toBeUndefined();
    const refused = { outcome: "refused", message: "invalid action" };
    expect(await off.tool(0, "give", { v: 5 })).toEqual(refused);
    expect(await off.tool(1, "give", { v: 5 })).toEqual(refused);
  });
});
