/** A belt ghost over a belt (d219): valid, marked as a turn, counted apart, and the label. */
import { describe, expect, it } from "vitest";
import { pitCentre } from "../gen";
import { M } from "../messages";
import { createRig } from "../testing";
import type { Rot } from "../types";
import {
  buildCount,
  dragGhost,
  ghostTiles,
  grabGhost,
  holdKind,
  IDLE,
  overBelt,
  placeProblem,
} from "./builder";
import { buildName, confirmLabel } from "./Hud";

const C = pitCentre(128);
const X = C + 6;
const Y = C + 6;

function setup() {
  const rig = createRig(1);
  rig.place(0, X + 0.5, Y + 2.5);
  const me = rig.state.players[rig.ids[0] as string] as { x: number; y: number };
  return { rig, me };
}

describe("a belt ghost over a belt", () => {
  it("is valid (green), where any other building is still red", () => {
    const { rig, me } = setup();
    rig.put("belt", X, Y, 0);
    rig.put("chest", X + 1, Y, 0);
    expect(placeProblem(rig.state, "belt", X, Y, me, [], 1)).toBeNull();
    expect(placeProblem(rig.state, "belt", X, Y, me, [], 0)).toBeNull(); // the same way: valid, nothing to do
    expect(placeProblem(rig.state, "belt", X + 1, Y, me, [], 0)).toBe(M.cannotBuildThere);
    // A chest or a mine onto a belt is still red.
    expect(placeProblem(rig.state, "chest", X, Y, me, [], 0)).toBe(M.cannotBuildThere);
    // Out of reach is still red.
    expect(placeProblem(rig.state, "belt", X, Y, { x: 5, y: 5 }, [], 1)).toBe(M.tooFar);
  });

  it("the host and the client agree: what the client calls green the rules accept", () => {
    const { rig, me } = setup();
    rig.put("belt", X, Y, 0);
    for (const rot of [0, 1, 2, 3] as Rot[]) {
      expect(placeProblem(rig.state, "belt", X, Y, me, [], rot)).toBeNull();
      expect(() =>
        rig.act(0, { type: "place", slot: 0, item: "belt", x: X, y: Y, rot }),
      ).not.toThrow();
    }
  });

  it("says turn, same or nothing", () => {
    const { rig } = setup();
    rig.put("belt", X, Y, 2);
    expect(overBelt(rig.state, "belt", X, Y, 1)).toBe("turn");
    expect(overBelt(rig.state, "belt", X, Y, 2)).toBe("same");
    expect(overBelt(rig.state, "belt", X + 3, Y, 2)).toBeNull();
    expect(overBelt(rig.state, "chest", X, Y, 2)).toBeNull();
  });

  it("a line across belts is cut by the empty tiles only", () => {
    const { rig } = setup();
    // Belts on the 2nd and 3rd tile of a line along +x, pointing +y.
    rig.put("belt", X + 1, Y, 1);
    rig.put("belt", X + 2, Y, 1);
    const has = (t: { x: number; y: number }) => overBelt(rig.state, "belt", t.x, t.y, 0) !== null;
    let s = holdKind(IDLE, "belt");
    s = grabGhost({ ...s, origin: { x: X, y: Y } }, { x: X, y: Y }, false);
    // Two belts in hand: 2 empty tiles are paid for, the 2 crossed belts come free.
    s = dragGhost(s, { x: X + 9, y: Y }, 2, has);
    expect(s.path).toEqual([
      { x: X, y: Y },
      { x: X + 1, y: Y },
      { x: X + 2, y: Y },
      { x: X + 3, y: Y },
    ]);
    const tiles = ghostTiles(
      s,
      (k, x, y, rot) =>
        placeProblem(rig.state, k, x, y, rig.state.players[rig.ids[0] as string] as never, [], rot),
      (k, x, y, rot) => overBelt(rig.state, k, x, y, rot),
    );
    expect(tiles.map((t) => t.ok)).toEqual([true, true, true, true]);
    expect(tiles.map((t) => t.over)).toEqual([null, "turn", "turn", null]);
    expect(buildCount(tiles)).toEqual({ fresh: 2, turned: 2 });
    // Without the crossing belts the same two belts would stop the line at 2 tiles.
    const cut = dragGhost(
      grabGhost({ ...s, grab: null, path: null }, { x: X, y: Y }, false),
      { x: X + 9, y: Y },
      2,
    );
    expect(cut.path).toHaveLength(2);
  });

  it("a line of belts with none to spare for an empty tile is cut before it", () => {
    const { rig } = setup();
    rig.put("belt", X + 1, Y, 1);
    const has = (t: { x: number; y: number }) => overBelt(rig.state, "belt", t.x, t.y, 0) !== null;
    let s = holdKind(IDLE, "belt");
    s = grabGhost({ ...s, origin: { x: X, y: Y } }, { x: X, y: Y }, false);
    s = dragGhost(s, { x: X + 9, y: Y }, 1, has);
    expect(s.path).toEqual([
      { x: X, y: Y },
      { x: X + 1, y: Y },
    ]);
  });

  it("the line's turn and carets come from its own path", () => {
    const { rig } = setup();
    rig.put("belt", X, Y, 3);
    let s = holdKind(IDLE, "belt");
    s = grabGhost({ ...s, origin: { x: X, y: Y } }, { x: X, y: Y }, false);
    s = dragGhost(s, { x: X + 2, y: Y }, 9);
    const t = ghostTiles(
      s,
      () => null,
      (k, x, y, rot) => overBelt(rig.state, k, x, y, rot),
    );
    expect(t[0]).toMatchObject({ rot: 0, over: "turn" });
  });
});

describe("the confirm label", () => {
  it("names the belts placed and the belts turned", () => {
    expect(confirmLabel("belt", 1, 0)).toBe("Place belt");
    expect(confirmLabel("belt", 4, 0)).toBe("Place 4 belts");
    expect(confirmLabel("belt", 3, 2)).toBe("Place 3 belts, turn 2");
    expect(confirmLabel("belt", 1, 1)).toBe("Place belt, turn 1");
    expect(confirmLabel("belt", 0, 1)).toBe("Turn belt");
    expect(confirmLabel("belt", 0, 3)).toBe("Turn 3 belts");
  });

  it("names a crafter as the game does, not by its kind id", () => {
    expect(buildName("belt")).toBe("belt");
    expect(buildName("smelter")).toBe("smelter");
    expect(buildName("crafter-1")).toBe("Crafter I");
    expect(buildName("crafter-3")).toBe("Crafter III");
    expect(confirmLabel(buildName("crafter-2"), 1, 0)).toBe("Place Crafter II");
  });
});
