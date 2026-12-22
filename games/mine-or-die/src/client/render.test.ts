/**
 * The renderer's pure helpers: walking against standing from the position, the stride and swing
 * frames, and which tile a working player is working on (decision 178).
 */
import { describe, expect, it } from "vitest";
import type { Ctx } from "../art/draw";
import { POSE_COUNT, POSE_IDLE, swingPose, walkPose } from "../art/figure";
import { drawWorkTile } from "../art/things";
import {
  knownTarget,
  type Motion,
  poseOf,
  type ScenePlayer,
  SWING_FRAME_MS,
  stepMotion,
  strideFrame,
  swingFrame,
  WALK_HOLD_MS,
  workTile,
} from "./render";

/** A canvas context that only remembers every colour it was given to paint with. */
function paintedColours(draw: (c: Ctx) => void): Set<string> {
  const seen = new Set<string>();
  const c = new Proxy(
    {},
    {
      get: () => () => undefined,
      set: (_t, key, value) => {
        if (key === "strokeStyle" || key === "fillStyle") seen.add(String(value));
        return true;
      },
    },
  ) as unknown as Ctx;
  draw(c);
  return seen;
}

describe("the work highlight", () => {
  it("is drawn in the worker's own colour, with a dark under-stroke, never the old yellow", () => {
    const blue = paintedColours((c) => drawWorkTile(c, "#4f9dff"));
    const pink = paintedColours((c) => drawWorkTile(c, "#ff7ab8"));
    expect(blue.has("#4f9dff")).toBe(true);
    expect(pink.has("#ff7ab8")).toBe(true);
    expect(blue.has("#ff7ab8")).toBe(false);
    expect(blue.has("#120c04")).toBe(true);
    for (const old of ["#ffd36a", "#ffb830", "#ffc94a", "#ffe27a"])
      expect(blue.has(old)).toBe(false);
  });
});

const motion = (): Motion => ({
  x: 0,
  y: 0,
  phase: 0,
  movedAt: -1e9,
  seen: false,
  at: Number.NEGATIVE_INFINITY,
  extra: 0,
});
const player = (over: Partial<ScenePlayer> = {}): ScenePlayer => ({
  seat: 0,
  x: 5.5,
  y: 5.5,
  face: 0,
  working: false,
  job: 0,
  progress: 0,
  colour: "#e04040",
  ...over,
});

describe("walk cycle", () => {
  it("stands until the position changes, and walks for a moment after", () => {
    const m = motion();
    stepMotion(m, 5, 5, 1000);
    expect(poseOf(player(), m, 1000)).toBe(POSE_IDLE);
    stepMotion(m, 5.2, 5, 1016);
    expect(poseOf(player(), m, 1016)).toBeGreaterThanOrEqual(walkPose(0));
    expect(poseOf(player(), m, 1016)).toBeLessThanOrEqual(walkPose(3));
    expect(poseOf(player(), m, 1016 + WALK_HOLD_MS - 1)).not.toBe(POSE_IDLE);
    expect(poseOf(player(), m, 1016 + WALK_HOLD_MS + 1)).toBe(POSE_IDLE);
  });

  it("goes through all four frames as the distance grows, whatever the frame rate", () => {
    const m = motion();
    stepMotion(m, 0, 0, 0);
    const seen = new Set<number>();
    for (let i = 1; i <= 40; i++) {
      stepMotion(m, i * 0.1, 0, i * 16);
      seen.add(strideFrame(m.phase));
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
    // Three tiles are one cycle: the same frame again.
    const a = motion();
    stepMotion(a, 0, 0, 0);
    stepMotion(a, 2.99, 0, 1);
    stepMotion(a, 3, 0, 2);
    expect(strideFrame(a.phase)).toBe(0);
  });

  it("a jump (a restored game, a respawn) is not a walk", () => {
    const m = motion();
    stepMotion(m, 5, 5, 0);
    stepMotion(m, 40, 40, 16);
    expect(m.phase).toBe(0);
    expect(poseOf(player(), m, 16)).toBe(POSE_IDLE);
  });
});

describe("tool swing", () => {
  it("loops four frames on the clock, with the pick for mining and the axe for chopping", () => {
    const m = motion();
    expect(swingFrame(0)).toBe(0);
    expect(swingFrame(SWING_FRAME_MS * 3)).toBe(3);
    expect(swingFrame(SWING_FRAME_MS * 4)).toBe(0);
    expect(poseOf(player({ working: true, job: 1 }), m, 0)).toBe(swingPose(false, 0));
    expect(poseOf(player({ working: true, job: 2 }), m, SWING_FRAME_MS * 2)).toBe(
      swingPose(true, 2),
    );
  });

  it("works even when the position moved a little", () => {
    const m = motion();
    stepMotion(m, 5, 5, 0);
    stepMotion(m, 5.1, 5, 16);
    expect(poseOf(player({ working: true, job: 1 }), m, 16)).toBe(swingPose(false, 0));
  });

  it("every pose is a distinct number inside the cache's table", () => {
    const all = [POSE_IDLE];
    for (let f = 0; f < 4; f++) all.push(walkPose(f), swingPose(false, f), swingPose(true, f));
    expect(new Set(all).size).toBe(POSE_COUNT);
    expect(Math.max(...all)).toBe(POSE_COUNT - 1);
  });
});

describe("the tile being worked", () => {
  const out = { x: 0, y: 0 };

  it("is the nearest tile in reach on the side the player faces", () => {
    // Standing at (5.5, 5.5): ore at (6, 5) is right ahead (+x), ore at (4, 5) is behind.
    const has = (x: number, y: number) => (x === 6 && y === 5) || (x === 4 && y === 5);
    expect(workTile(5.5, 5.5, 0, has, out)).toBe(true);
    expect(out).toEqual({ x: 6, y: 5 });
    expect(workTile(5.5, 5.5, 2, has, out)).toBe(true);
    expect(out).toEqual({ x: 4, y: 5 });
    expect(workTile(5.5, 5.5, 1, has, out)).toBe(false);
  });

  it("ignores tiles out of reach and picks the closer of two", () => {
    // Reach is 2.5 tiles from the player to the tile's centre (d180): tile 8 is 3 away.
    expect(workTile(5.5, 5.5, 0, (x, y) => x === 8 && y === 5, out)).toBe(false);
    expect(workTile(5.5, 5.5, 0, (x, y) => y === 5 && (x === 6 || x === 7), out)).toBe(true);
    expect(out).toEqual({ x: 6, y: 5 });
  });

  it("reaches 2.5 tiles: the tile two ahead is worked, three ahead is not", () => {
    expect(workTile(5.5, 5.5, 0, (x, y) => x === 7 && y === 5, out)).toBe(true);
    expect(out).toEqual({ x: 7, y: 5 });
    expect(workTile(5.5, 5.5, 0, (x, y) => x === 8 && y === 5, out)).toBe(false);
    // The centre of tile 7 is 7.5: exactly 2.5 from x = 5.0 (in), 2.6 from x = 4.9 (out).
    expect(workTile(5.0, 5.5, 0, (x, y) => x === 7 && y === 5, out)).toBe(true);
    expect(workTile(4.9, 5.5, 0, (x, y) => x === 7 && y === 5, out)).toBe(false);
    // The nearest of the facing tiles wins even when a farther one is also in reach.
    expect(workTile(5.5, 5.5, 0, (x, y) => y === 5 && (x === 7 || x === 6), out)).toBe(true);
    expect(out).toEqual({ x: 6, y: 5 });
  });

  it("uses the tile you tapped when it is a valid job, else falls back to the guess", () => {
    const has = (x: number, y: number) => x === 6 && y === 5;
    const mine = player({ working: true, job: 1, target: { x: 6, y: 5 } });
    expect(knownTarget(mine, has, out)).toBe(true);
    expect(out).toEqual({ x: 6, y: 5 });
    // Nothing there any more, out of reach, or no tap known: not used.
    expect(knownTarget(mine, () => false, out)).toBe(false);
    expect(knownTarget({ ...mine, target: { x: 9, y: 5 } }, () => true, out)).toBe(false);
    // Tile 8 is 3 away from 5.5 (out); tile 7 is 2 away (in).
    expect(knownTarget({ ...mine, target: { x: 8, y: 5 } }, () => true, out)).toBe(false);
    expect(knownTarget({ ...mine, target: { x: 7, y: 5 } }, () => true, out)).toBe(true);
    expect(knownTarget({ ...mine, target: null }, has, out)).toBe(false);
    expect(knownTarget(player({ working: true, job: 1 }), has, out)).toBe(false);
  });

  it("agrees with how the rules turn a player toward a tile (stronger axis)", () => {
    // The tile (6, 6) is diagonal: equal axes turn along x, as `faceTo` does.
    expect(workTile(5.5, 5.5, 0, (x, y) => x === 6 && y === 6, out)).toBe(true);
    expect(workTile(5.5, 5.5, 1, (x, y) => x === 6 && y === 6, out)).toBe(false);
  });
});
