/**
 * Test tools in a loaded world: whether the cheats are on is the loading page's own build, never
 * the save. Start, reload restore, Continue (`fromSave`) and the owner coming back all keep the
 * tools working in a tools build; a build without tool code loads the same save with them off.
 */
import { GameError } from "@games/game";
import { createFakeClock } from "@games/relay-core";
import { afterEach, describe, expect, it } from "vitest";
import {
  failRejoin,
  makeLoad,
  makeTable,
  type Page,
  refuseSeats,
  rejoinModes,
  type SaveState,
  type SaveTable,
  saveGame,
  takeEnvelope,
} from "./savegame.fixture";
import { defineHostTools, type RoundState } from "./types";
import { inProcessSimulation } from "./worker";

afterEach(() => {
  refuseSeats.clear();
  failRejoin.on = false;
  rejoinModes.length = 0;
});

const tools = defineHostTools<SaveState, string, null>({
  apply(state, _scratch, actor, id, args) {
    if (id === "give") {
      state.total += (args as { v: number }).v;
      return { note: `${actor} gave themselves` };
    }
    throw new GameError("Unknown tool");
  },
});

const host = (t: SaveTable) => t.hostGame() as NonNullable<ReturnType<SaveTable["hostGame"]>>;
const accepted = { outcome: "accepted" };
const refused = { outcome: "refused", message: "invalid action" };

/** A tools-build table, a running round, and the envelope of a save of it. */
async function savedWorld() {
  const a = await makeTable({ current: {} }, 3, tools);
  await a.start();
  await a.ticks(60);
  expect(await a.tool(0, "give", { v: 1 })).toEqual(accepted);
  const { env } = await takeEnvelope(a);
  return { a, env };
}

describe("test tools in a loaded world", () => {
  it("Continue (fromSave) in a tools build keeps the tools working", async () => {
    const { env } = await savedWorld();
    const t = await makeTable({ current: { fromSave: env } }, 3, tools);
    await t.start();
    await t.ticks(10);
    expect(host(t).tools).toBe(true);
    expect(await t.tool(0, "give", { v: 5 })).toEqual(accepted);
    expect(await t.tool(1, "give", { v: 5 })).toEqual(accepted);
  });

  it("a reload restore in a tools build keeps the tools working", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page, 3, tools);
    await t.start();
    await t.ticks(60);
    const { env } = await takeEnvelope(t);
    await t.ticks(30);
    const load = makeLoad();
    page.current = { restore: load.restore };
    await t.reload(0);
    await t.settle();
    load.settle({ status: "save", envelope: env });
    await t.advance(400);
    expect(host(t).tools).toBe(true);
    expect(await t.tool(0, "give", { v: 5 })).toEqual(accepted);
    await t.ticks(100); // day transitions go by (the host store fills every 30 ticks)
    expect(host(t).tools).toBe(true);
    expect(await t.tool(1, "give", { v: 5 })).toEqual(accepted);
  });

  it("a Continue room reloaded in the lobby starts from the save with tools", async () => {
    const { env } = await savedWorld();
    const page: Page = { current: {} };
    const t = await makeTable(page, 3, tools);
    page.current = {
      restore: {
        load: () => Promise.resolve({ status: "save", envelope: env }),
        loadForStart: () => Promise.resolve({ status: "save", envelope: env }),
      },
    };
    await t.reload(0);
    await t.settle();
    await t.start();
    await t.ticks(10);
    expect(host(t).tools).toBe(true);
    expect(await t.tool(0, "give", { v: 5 })).toEqual(accepted);
  });

  it("the owner going away and coming back (Go on) keeps the tools working", async () => {
    const t = await makeTable({ current: {} }, 3, tools);
    await t.start();
    await t.ticks(40);
    await t.setVisible(0, false);
    await t.advance(1_000);
    await t.setVisible(0, true);
    await t.advance(1_000);
    await t.ticks(40);
    expect(host(t).tools).toBe(true);
    expect(await t.tool(0, "give", { v: 5 })).toEqual(accepted);
  });

  it("the owner hiding and showing the page right after Start keeps the tools working", async () => {
    const t = await makeTable({ current: {} }, 3, tools);
    await t.start();
    // Before the first save reaches the relay.
    await t.setVisible(0, false);
    await t.advance(300);
    await t.setVisible(0, true);
    await t.advance(1_000);
    expect(host(t).tools).toBe(true);
    expect(await t.tool(0, "give", { v: 5 })).toEqual(accepted);
    expect(await t.tool(1, "give", { v: 5 })).toEqual(accepted);
  });

  it("a guest waiting for the let-in, then the owner's tap: tools work after it and after a day", async () => {
    const t = await makeTable({ current: {} }, 3, tools);
    await t.start();
    await t.ticks(20);
    const j = await t.addPlayer("Dana");
    await t.advance(500);
    // Pending: no seat, so no call goes through.
    expect(await t.tool(j, "give", { v: 1 })).toEqual({ outcome: "cancelled" });
    const id = t.sessions[j]?.getSnapshot().me as string;
    expect(t.sessions[0]?.letIn(id)).toBe(true);
    await t.advance(500);
    expect(host(t).seats).toContain(id);
    expect(host(t).tools).toBe(true);
    expect(await t.tool(j, "give", { v: 5 })).toEqual(accepted);
    await t.ticks(40); // a day goes by (every 30 ticks)
    expect(host(t).tools).toBe(true);
    expect(await t.tool(j, "give", { v: 5 })).toEqual(accepted);
    expect(await t.tool(0, "give", { v: 5 })).toEqual(accepted);
  });

  it("a build without tool code loads a save of a tools world with the tools off", async () => {
    const { env } = await savedWorld();
    const t = await makeTable({ current: { fromSave: env } }, 3);
    await t.start();
    await t.ticks(10);
    expect(host(t).tools).toBeUndefined();
    expect(await t.tool(0, "give", { v: 5 })).toEqual(refused);
    // A guest cannot switch them on either.
    expect(await t.tool(1, "give", { v: 5 })).toEqual(refused);
    expect(host(t).tools).toBeUndefined();
  });

  it("a reload restore without tool code leaves the tools off, even if the round had them", async () => {
    const { env } = await savedWorld();
    const page: Page = { current: {} };
    const t = await makeTable(page, 3);
    await t.start();
    await t.ticks(60);
    // The room's checkpoint round carries the flag (a round of a tools run): the relay comes back
    // from it, and the restored round must not take the flag from it.
    const snap = t.snapshot();
    const room = snap.rooms[0] as { checkpoint?: { state?: { game?: { tools?: true } } } };
    const round = room.checkpoint?.state?.game;
    expect(round, "the checkpoint round is readable").toBeDefined();
    (round as { tools?: true }).tools = true;
    await t.restart({ snapshot: snap });
    await t.settle();
    const load = makeLoad();
    page.current = { restore: load.restore };
    await t.reload(0);
    await t.settle();
    load.settle({ status: "save", envelope: env });
    await t.advance(400);
    expect(host(t).tools).toBeUndefined();
    expect(await t.tool(0, "give", { v: 1 })).toEqual(refused);
    expect(await t.tool(1, "give", { v: 1 })).toEqual(refused);
  });

  // The session hands the worker a state of its own making; whatever flag that carries, the worker
  // goes by its build.
  it("a run start takes the flag from the worker's build, not from the state it is given", () => {
    const loadedFlag = (withTools: boolean, carried: boolean) => {
      const port = inProcessSimulation(saveGame, {
        clock: createFakeClock(),
        ...(withTools && { tools }),
      });
      let state: RoundState<SaveState> | undefined;
      port.listen((m) => {
        if (m.t === "full") state = m.state as RoundState<SaveState>;
      });
      port.post({
        t: "load",
        sim: 1,
        state: {
          f: 1,
          round: 1,
          tick: 0,
          rng: 1,
          seats: ["a"],
          game: { ticks: 0, sum: 0, draws: [], total: 0, owned: {}, gone: [], done: false },
          batch: 0,
          acts: {},
          ...(carried && { tools: true as const }),
        },
        offset: 0,
        own: true,
      });
      port.post({ t: "full" });
      if (!state) throw new Error("no full state");
      return state.tools;
    };
    expect(loadedFlag(false, true)).toBeUndefined();
    expect(loadedFlag(false, false)).toBeUndefined();
    expect(loadedFlag(true, false)).toBe(true);
    expect(loadedFlag(true, true)).toBe(true);
  });
});
