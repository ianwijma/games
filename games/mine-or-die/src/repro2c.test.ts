/**
 * Reproductions for the open design findings of slice 2C (docs/mine-or-die/specs/2c-stream-scale.md).
 * They PASS on today's code and document today's behaviour; each is meant to be flipped into a
 * regression test once the finding is fixed.
 */
import { createRealtimeTable, type RealtimeTable } from "@games/realtime/testing";
import { describe, expect, it } from "vitest";
import { game } from "./game";
import { tools } from "./tools/host";
import type { Action, Config, Controls, Event, Snapshot, State } from "./types";

type Table = RealtimeTable<State, Controls, Action, Config, Snapshot, Event>;

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

describe("2C reproductions: Mine or Die", () => {
  it("repro R3-M3: a guest asking to join during the shift is admitted at once on the owner's tap (it does NOT stay pending until the day)", async () => {
    const t = (await createRealtimeTable(game, { players: 2, tools })) as Table;
    await t.run(t.sessions[0]?.configure({ seed: 21 }) as Promise<void>);
    await t.start();
    await t.advance(500);
    expect((await t.tool(0, "quota")).outcome).toBe("accepted");
    expect((await t.tool(0, "dayEnd")).outcome).toBe("accepted");
    await t.advance(500);
    const round = () => must(t.hostGame());
    expect(round().game.phase).toBe("shift");

    const j = await t.addPlayer("Dana");
    await t.advance(300);
    const id = must(t.sessions[j]?.getSnapshot().me);
    const owner = must(t.sessions[0]);
    // Before the owner decides: on the roster as a joiner, not seated.
    expect(owner.joiners()).toHaveLength(1);
    expect(round().seats).not.toContain(id);

    // The owner's tap, still in the shift: today the game's `admit` passes the shift.
    expect(owner.letIn(id)).toBe(true);
    await t.advance(500);
    expect(round().game.phase).toBe("shift");
    expect(round().seats).toContain(id);
    expect(owner.joiners()).toEqual([]);
  });
});
