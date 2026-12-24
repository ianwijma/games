/**
 * 2B review item 5: which world a Start belongs to. `onRunStart` tells the shell whether the run
 * began from a stored save, and a Continue room that is reloaded in the lobby still starts from it.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { RealtimeSessionOptions, RestoreOutcome } from "./client";
import {
  failRejoin,
  makeTable,
  type Page,
  refuseSeats,
  rejoinModes,
  type SaveTable,
  takeEnvelope,
} from "./savegame.fixture";

afterEach(() => {
  refuseSeats.clear();
  failRejoin.on = false;
  rejoinModes.length = 0;
});

const host = (t: SaveTable) => t.hostGame() as NonNullable<ReturnType<SaveTable["hostGame"]>>;

async function stored() {
  const a = await makeTable({ current: {} });
  await a.start();
  await a.ticks(60);
  const { cap, env } = await takeEnvelope(a);
  rejoinModes.length = 0;
  return { cap, env };
}

describe("onRunStart: which world a Start belongs to", () => {
  it("a fresh Start is not from a save; Continue is; Back to lobby then Start is not again", async () => {
    const fresh: boolean[] = [];
    const a = await makeTable({ current: { onRunStart: (e) => fresh.push(e.usedSave) } });
    await a.start();
    expect(fresh).toEqual([false]);

    const { env } = await stored();
    const events: boolean[] = [];
    const t = await makeTable({
      current: { fromSave: env, onRunStart: (e) => events.push(e.usedSave) },
    });
    await t.start();
    expect(events).toEqual([true]);
    await t.ticks(30);
    await t.backToLobby();
    await t.start();
    expect(events).toEqual([true, false]);
  });
});

describe("another world picked in the lobby (pickSave)", () => {
  const owner = (t: SaveTable) => t.sessions[0] as NonNullable<SaveTable["sessions"][0]>;

  it("the next Start is that save, also after Back to lobby, and null makes it a fresh world", async () => {
    const { cap, env } = await stored();
    const events: boolean[] = [];
    const t = await makeTable({ current: { onRunStart: (e) => events.push(e.usedSave) } });
    expect(owner(t).pickSave(env)).toBe(true);
    await t.start();
    expect(events).toEqual([true]);
    expect(rejoinModes).toEqual(["continue"]);
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
    await t.ticks(30);
    await t.backToLobby();
    // Picked again after a round: the same save, from where it was stored.
    expect(owner(t).pickSave(env)).toBe(true);
    await t.start();
    expect(events).toEqual([true, true]);
    expect(host(t).tick).toBeLessThan(cap.tick + 30);
    await t.backToLobby();
    expect(owner(t).pickSave(env)).toBe(true);
    expect(owner(t).pickSave(null)).toBe(true);
    await t.start();
    expect(events).toEqual([true, true, false]);
    expect(host(t).tick).toBeLessThan(30);
  });

  it("takes the place of the save the page was made with", async () => {
    const { env } = await stored();
    const events: boolean[] = [];
    const t = await makeTable({
      current: { fromSave: env, onRunStart: (e) => events.push(e.usedSave) },
    });
    expect(owner(t).pickSave(null)).toBe(true);
    await t.start();
    expect(events).toEqual([false]);
    expect(rejoinModes).toEqual([]);
  });

  it("wins from a read that is still on its way, and a later re-election asks for the new world", async () => {
    const { env } = await stored();
    const page: Page = { current: {} };
    const t = await makeTable(page);
    const events: boolean[] = [];
    let settle!: (outcome: RestoreOutcome) => void;
    page.current = {
      restore: {
        load: () => null,
        loadForStart: () =>
          new Promise<RestoreOutcome>((resolve) => {
            settle = resolve;
          }),
      },
      onRunStart: (e) => events.push(e.usedSave),
    };
    await t.reload(0);
    await t.settle();
    expect(owner(t).pickSave(null)).toBe(true);
    settle({ status: "save", envelope: env });
    await t.settle();
    await t.start();
    expect(events).toEqual([false]);
    await t.ticks(30);
    const before = host(t).tick;
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(500);
    expect(rejoinModes).toEqual([]);
    expect(host(t).tick).toBeGreaterThan(before);
  });

  it("does nothing on a guest's page or while a round runs", async () => {
    const { env } = await stored();
    const events: boolean[] = [];
    const t = await makeTable({ current: { onRunStart: (e) => events.push(e.usedSave) } });
    expect(t.sessions[1]?.pickSave(env)).toBe(false);
    await t.start();
    expect(owner(t).pickSave(env)).toBe(false);
    await t.backToLobby();
    await t.start();
    expect(events).toEqual([false, false]);
  });
});

describe("a Continue room reloaded in the lobby", () => {
  const lobbyLoad = (outcome: RestoreOutcome) => {
    const calls = { start: 0, running: 0 };
    const options: Partial<RealtimeSessionOptions> = {
      restore: {
        load() {
          calls.running++;
          return Promise.resolve(outcome);
        },
        loadForStart() {
          calls.start++;
          return Promise.resolve(outcome);
        },
      },
    };
    return { calls, options };
  };

  it("starts from the save, is that world, and a later re-election restores nothing over it", async () => {
    const { cap, env } = await stored();
    const page: Page = { current: {} };
    const t = await makeTable(page);
    const events: boolean[] = [];
    const { calls, options } = lobbyLoad({ status: "save", envelope: env });
    page.current = { ...options, onRunStart: (e) => events.push(e.usedSave) };
    await t.reload(0);
    await t.settle();
    await t.start();
    expect(rejoinModes).toEqual(["continue"]);
    expect(events).toEqual([true]);
    expect(host(t).tick).toBeGreaterThanOrEqual(cap.tick);
    expect(host(t).game.draws.slice(0, cap.tick)).toEqual(cap.state.draws);
    expect(calls.start).toBe(1);

    await t.ticks(30);
    const before = host(t).tick;
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(500);
    expect(calls.running).toBe(0);
    expect(host(t).tick).toBeGreaterThan(before);
  });

  it("an ended save is not used: the Start is a fresh world", async () => {
    const { env } = await stored();
    const page: Page = { current: {} };
    const t = await makeTable(page);
    const events: boolean[] = [];
    const { options } = lobbyLoad({ status: "save", envelope: { ...env, ended: true } });
    page.current = { ...options, onRunStart: (e) => events.push(e.usedSave) };
    await t.reload(0);
    await t.settle();
    await t.start();
    expect(rejoinModes).toEqual([]);
    expect(events).toEqual([false]);
  });
});

describe("one load per page (2B re-review item 1)", () => {
  /** The owner's page reloads mid-run; both of the shell's entries answer the mid-run row. */
  async function reloadedMidRun() {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    await t.start();
    await t.ticks(60);
    const { env } = await takeEnvelope(t);
    await t.ticks(30);
    rejoinModes.length = 0;
    const calls = { start: 0, running: 0 };
    const events: boolean[] = [];
    const outcome = (): Promise<RestoreOutcome> =>
      Promise.resolve({ status: "save", envelope: env });
    page.current = {
      restore: {
        load() {
          calls.running++;
          return outcome();
        },
        loadForStart() {
          calls.start++;
          return outcome();
        },
      },
      onRunStart: (e) => events.push(e.usedSave),
    };
    await t.reload(0);
    await t.settle();
    await t.advance(500);
    return { t, calls, events, env };
  }

  it("a mid-run reload asks the shell for the world exactly once", async () => {
    const { t, calls } = await reloadedMidRun();
    expect(calls.start + calls.running).toBe(1);
    expect(rejoinModes).toEqual(["recover"]);
    expect(host(t).tick).toBeGreaterThan(0);
  });

  it("reload mid-run, play, Back to lobby, Start: the stale envelope is not used", async () => {
    const { t, events } = await reloadedMidRun();
    await t.ticks(30);
    await t.backToLobby();
    await t.settle();
    await t.start();
    expect(rejoinModes).toEqual(["recover"]);
    expect(events).toEqual([false]);
    expect(host(t).tick).toBeLessThan(30);
  });

  it("after game over, Back to lobby and Start never restore a stored world", async () => {
    const { t, events } = await reloadedMidRun();
    await t.act(0, { type: "finish" });
    await t.advance(500);
    await t.backToLobby();
    await t.settle();
    await t.start();
    expect(rejoinModes).toEqual(["recover"]);
    expect(events).toEqual([false]);
  });
});

describe("a failed load in a Continue lobby (2B re-review item 2)", () => {
  it("Start is a fresh run (no save used) and a reconnect does not recover the old world", async () => {
    const page: Page = { current: {} };
    const t = await makeTable(page);
    const events: boolean[] = [];
    let loads = 0;
    page.current = {
      restore: {
        load() {
          loads++;
          return Promise.resolve({
            status: "error",
            kind: "unreadable",
            message: "The saved world could not be read. Try again.",
          } satisfies RestoreOutcome);
        },
        loadForStart() {
          loads++;
          return Promise.resolve({
            status: "error",
            kind: "unreadable",
            message: "The saved world could not be read. Try again.",
          } satisfies RestoreOutcome);
        },
      },
      onRunStart: (e) => events.push(e.usedSave),
    };
    await t.reload(0);
    await t.settle();
    await t.start();
    expect(events).toEqual([false]);
    await t.ticks(30);
    const before = host(t).tick;
    await t.disconnect(0);
    await t.reconnect(0);
    await t.advance(500);
    expect(loads).toBe(1);
    expect(host(t).tick).toBeGreaterThan(before);
    expect(rejoinModes).toEqual([]);
  });
});
