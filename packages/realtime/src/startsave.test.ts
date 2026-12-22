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
