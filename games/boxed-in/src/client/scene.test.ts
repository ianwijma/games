import type { RealtimeFrame } from "@games/realtime";
import { describe, expect, it, test } from "vitest";
import { snapshotOf } from "../rules/sync";
import { type Event, type Snapshot, type State, TICK_RATE } from "../rules/types";
import { LID_PHASES } from "../rules/zone";
import { createRig } from "../testing";
import type { Game } from "./accessors";
import { lidChipText } from "./Hud";
import { createSceneBuilder } from "./scene";

/** A frame as the board gets it right after a restore: the round copy, no snapshot yet. */
function restoredFrame(state: State): RealtimeFrame<State, Snapshot, Event> {
  const game: Game = {
    f: 1,
    round: 1,
    tick: 0,
    rng: 1,
    seats: state.players.map((_, i) => `p${i}`),
    game: state,
    batch: 0,
    acts: {},
  };
  return {
    now: 0,
    latest: null,
    shown: null,
    predicted: null,
    events: [],
    near: [],
    restored: true,
    game,
  };
}

describe("lid countdown", () => {
  test("one countdown runs from the grace period into the first warning without a jump", () => {
    const r = createRig(2);
    const at = r.state.lid.at;
    const warnMs =
      (LID_PHASES[0]?.end ?? 0) * (r.state.lid.k / (r.state.lid.pace ?? 1)) * (1000 / TICK_RATE);
    const at0 = (tick: number) => {
      const base = restoredFrame(r.state);
      const rec = { tick, at: 0, acks: [0, 0], snapshot: snapshotOf(r.state, r.scratch) };
      const frame: RealtimeFrame<State, Snapshot, Event> = {
        ...base,
        restored: false,
        latest: rec,
        shown: { from: rec, to: rec, frac: 0 },
      };
      return createSceneBuilder().build(frame, { ownSeat: 0, viewSeat: 0 }).lid;
    };
    const text = (ms: number) => {
      const s = Math.ceil(Math.round(ms) / 1000);
      return `Lid closes in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    // At the start: grace plus the whole first warning.
    const start = at0(0);
    expect(start?.kind).toBe("warn");
    expect(start?.warnLeftMs).toBeCloseTo((at * 1000) / TICK_RATE + warnMs, 3);
    expect(lidChipText(start)).toBe(text((at * 1000) / TICK_RATE + warnMs));
    // At the handover (grace over) the whole first warning is left, one tick on from the last
    // grace tick: no jump, no restart.
    const before = at0(at - 1);
    const after = at0(at);
    expect(after?.warnLeftMs).toBeCloseTo(warnMs, 3);
    expect((before?.warnLeftMs ?? 0) - (after?.warnLeftMs ?? 0)).toBeCloseTo(1000 / TICK_RATE, 3);
    expect(lidChipText(after)).toBe(text(warnMs));
  });
});

describe("scene own position", () => {
  test("ownPos drives the own token, the viewer and the camera instead of predicted", () => {
    const r = createRig(2);
    r.place(0, 10, 10, 0);
    r.place(1, 70, 70);
    const base = restoredFrame(r.state);
    const snap = snapshotOf(r.state, r.scratch);
    const rec = { tick: 1, at: 0, acks: [0, 0], snapshot: snap };
    const frame: RealtimeFrame<State, Snapshot, Event> = {
      ...base,
      restored: false,
      latest: rec,
      shown: { from: rec, to: rec, frac: 0 },
      predicted: { x: 10.4, y: 10 },
    };
    const input = { ownSeat: 0, viewSeat: 0 };
    const b = createSceneBuilder();
    const raw = b.build(frame, input);
    expect(raw.tokens.find((t) => t.self)?.x).toBeCloseTo(10.4);
    expect(raw.cam.x).toBeCloseTo(10.4);

    const s = createSceneBuilder().build(frame, { ...input, ownPos: { x: 10.25, y: 10.1 } });
    const own = s.tokens.find((t) => t.self);
    expect(own?.x).toBeCloseTo(10.25);
    expect(own?.y).toBeCloseTo(10.1);
    expect(s.cam.x).toBeCloseTo(10.25);
    expect(s.cam.y).toBeCloseTo(10.1);
    expect(s.viewer?.pos.x).toBeCloseTo(10.25);
    expect(s.viewer?.pos.y).toBeCloseTo(10.1);
  });
});

describe("reload and heal events", () => {
  /** Builds a scene per tick with the given flags on seat 0; returns the kinds each build emitted. */
  function run(flags: readonly { reload: boolean; heal: boolean }[]): string[][] {
    const r = createRig(2);
    r.place(0, 10, 10, 0);
    r.place(1, 70, 70);
    const builder = createSceneBuilder();
    const base = restoredFrame(r.state);
    const out: string[][] = [];
    flags.forEach((f, i) => {
      const p = r.state.players[0];
      if (!p) return;
      p.reloadAt = f.reload ? 100 : 0;
      p.healAt = f.heal ? 100 : 0;
      const rec = { tick: i + 1, at: 0, acks: [0, 0], snapshot: snapshotOf(r.state, r.scratch) };
      const frame: RealtimeFrame<State, Snapshot, Event> = {
        ...base,
        restored: false,
        latest: rec,
        shown: { from: rec, to: rec, frac: 0 },
      };
      const scene = builder.build(frame, { ownSeat: 0, viewSeat: 0 });
      out.push(
        scene.events.filter((e) => e.kind === "reload" || e.kind === "heal").map((e) => e.kind),
      );
    });
    return out;
  }

  const off = { reload: false, heal: false };

  it("emits reload once on the false to true edge, not while it stays on", () => {
    const out = run([off, off, { reload: true, heal: false }, { reload: true, heal: false }, off]);
    expect(out).toEqual([[], [], ["reload"], [], []]);
  });

  it("emits heal once on the false to true edge, and again after it ended", () => {
    const on = { reload: false, heal: true };
    const out = run([off, on, on, off, on]);
    expect(out).toEqual([[], ["heal"], [], [], ["heal"]]);
  });

  it("emits nothing for a flag that is already on in the first snapshot", () => {
    const out = run([
      { reload: true, heal: true },
      { reload: true, heal: true },
    ]);
    expect(out).toEqual([[], []]);
  });
});

describe("scene after a restore, before the first snapshot", () => {
  const rig = () => {
    const r = createRig(3);
    r.place(0, 10, 10, 0);
    r.place(1, 14, 10); // right in front of seat 0
    r.place(2, 70, 70); // far away
    return r;
  };
  const seats = (tokens: readonly { seat: number }[]) => tokens.map((t) => t.seat).sort();

  it("8: during play it shows only what the viewer's own field of view reaches", () => {
    const r = rig();
    const scene = createSceneBuilder().build(restoredFrame(r.state), {
      ownSeat: 0,
      viewSeat: 0,
    });
    expect(seats(scene.tokens)).toEqual([0, 1]);
    expect(scene.viewer).not.toBeNull();
  });

  it("8: during play a seat without a token of its own sees no player at all", () => {
    const r = rig();
    const scene = createSceneBuilder().build(restoredFrame(r.state), {
      ownSeat: null,
      viewSeat: null,
    });
    expect(scene.tokens).toHaveLength(0);
  });

  it("8: at the results screen every token is shown", () => {
    const r = rig();
    r.state.over = true;
    const scene = createSceneBuilder().build(restoredFrame(r.state), {
      ownSeat: 0,
      viewSeat: null,
    });
    expect(seats(scene.tokens)).toEqual([0, 1, 2]);
  });
});
