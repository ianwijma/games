import type { RealtimeFrame } from "@games/realtime";
import { describe, expect, it } from "vitest";
import type { Event, Snapshot, State } from "../rules/types";
import { createRig } from "../testing";
import type { Game } from "./accessors";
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
    restored: true,
    game,
  };
}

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
