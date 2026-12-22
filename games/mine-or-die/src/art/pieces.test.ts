/** The splitter and arm art: every turn draws, the turns differ, and the swing runs as described. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NODE_TICKS } from "../tuning";
import { ARM_FRAMES, armCycle, armFrame, armHand, armLoop, armPose, drawArm } from "./arm";
import type { Ctx } from "./draw";
import {
  drawSplitterBay,
  drawSplitterInner,
  drawSplitterShadow,
  exitLanes,
  insideItems,
  insideSpot,
  splitterLayout,
} from "./pieces";

const num = (a: unknown): string => (typeof a === "number" ? a.toFixed(2) : "");

function recorded(draw: (c: Ctx) => void): string {
  const log: string[] = [];
  const c = new Proxy(
    {},
    {
      get:
        (_t, key) =>
        (...args: unknown[]) => {
          log.push(`${String(key)}(${args.map(num).join(",")})`);
        },
      set: (_t, key, value) => {
        log.push(`${String(key)}=${String(value)}`);
        return true;
      },
    },
  ) as unknown as Ctx;
  draw(c);
  return log.join("\n");
}

const DIRS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Which neighbour tile a hand point is over: its offset from the middle of the tile, rounded. */
const side = (hand: readonly number[]): number[] => [
  Math.round((hand[0] as number) - 0.5) + 0,
  Math.round((hand[1] as number) - 0.5) + 0,
];

beforeEach(() => vi.stubGlobal("Path2D", class {}));
afterEach(() => vi.unstubAllGlobals());

describe("splitter art", () => {
  it("draws four different turns, each bay different from its neighbour", () => {
    for (const lane of [0, 1]) {
      const drawn = [0, 1, 2, 3].map((rot) => recorded((c) => drawSplitterBay(c, rot, lane)));
      for (const d of drawn) expect(d.length).toBeGreaterThan(100);
      expect(new Set(drawn).size).toBe(4);
    }
    for (const rot of [0, 1, 2, 3]) {
      expect(recorded((c) => drawSplitterBay(c, rot, 0))).not.toBe(
        recorded((c) => drawSplitterBay(c, rot, 1)),
      );
    }
  });

  it("the inside and the shadow draw, and differ with the turn", () => {
    const inner = [0, 1, 2, 3].map((rot) => recorded((c) => drawSplitterInner(c, rot)));
    expect(new Set(inner).size).toBeGreaterThanOrEqual(2);
    const shadow = [0, 1, 2, 3].map((rot) => recorded((c) => drawSplitterShadow(c, rot)));
    expect(new Set(shadow).size).toBe(4);
  });

  it("each item leaves by the lane the rules give it: alternating, or the one lane that leads on", () => {
    expect(exitLanes(2, 0, [true, true], 0)).toEqual([0, 1]);
    expect(exitLanes(2, 1, [true, true], 1)).toEqual([1, 0]);
    expect(exitLanes(2, 0, [true, true], 1)).toEqual([1, 0]); // the front one fell back to lane 1
    expect(exitLanes(2, 0, [false, true], 1)).toEqual([1, 1]);
    expect(exitLanes(2, 1, [true, false], -1)).toEqual([0, 0]);
    expect(exitLanes(2, 0, [false, false], -1)).toEqual([0, 1]);
    expect(exitLanes(0, 0, [true, true], 0)).toEqual([]);
  });

  it("an item is drawn in its own lane: the lane it came in by at the back, the one it leaves by at the front", () => {
    const [a] = insideItems([["coal", 0]], [{ from: 0, to: 1 }]);
    expect(a?.lane).toBe(0);
    const [b] = insideItems([["coal", NODE_TICKS]], [{ from: 0, to: 1 }]);
    expect(b?.lane).toBe(1);
    const [m] = insideItems([["coal", NODE_TICKS / 2]], [{ from: 0, to: 1 }]);
    expect(m?.lane).toBeCloseTo(0.5, 5);
  });

  it("when the front item leaves, the next one stays in its lane", () => {
    const lanes = [
      { from: 0, to: 0 },
      { from: 1, to: 1 },
    ];
    const both = insideItems(
      [
        ["coal", 2],
        ["stone", 1],
      ],
      lanes,
    );
    const after = insideItems([["stone", 1]], [lanes[1] as (typeof lanes)[number]]);
    expect(after[0]?.lane).toBe(both[1]?.lane);
    expect(after[0]?.lane).toBe(1);
  });

  it("the spot of an item is on its lane's tile, and moves along the flow", () => {
    // rot 0 faces +x, lane 1 is the tile at dy 1
    const back = insideSpot(0, { lane: 1, progress: 0 });
    const front = insideSpot(0, { lane: 1, progress: 1 });
    expect(back).toEqual({ x: 0, y: 1.5 });
    expect(front).toEqual({ x: 1, y: 1.5 });
    // rot 1 faces +y, lane 1 is the tile at dx -1
    expect(insideSpot(1, { lane: 1, progress: 0.5 })).toEqual({ x: -0.5, y: 0.5 });
    // between the lanes it is half way across
    expect(insideSpot(0, { lane: 0.5, progress: 0.5 })).toEqual({ x: 0.5, y: 1 });
  });

  it("the layout names the two tiles and, per lane, the tile it takes from and gives to", () => {
    // Each list is lane 0's dx, dy then lane 1's dx, dy.
    const want = [
      // rot 0 faces +x: its right is +y
      { tiles: [0, 0, 0, 1], ins: [-1, 0, -1, 1], outs: [1, 0, 1, 1] },
      // rot 1 faces +y: its right is -x
      { tiles: [0, 0, -1, 0], ins: [0, -1, -1, -1], outs: [0, 1, -1, 1] },
      // rot 2 faces -x: its right is -y
      { tiles: [0, 0, 0, -1], ins: [1, 0, 1, -1], outs: [-1, 0, -1, -1] },
      // rot 3 faces -y: its right is +x
      { tiles: [0, 0, 1, 0], ins: [0, 1, 1, 1], outs: [0, -1, 1, -1] },
    ];
    const lanes = (p: number[]) => [
      { dx: p[0], dy: p[1] },
      { dx: p[2], dy: p[3] },
    ];
    for (const rot of [0, 1, 2, 3] as const) {
      const layout = splitterLayout(rot);
      const w = want[rot] as (typeof want)[number];
      expect(layout.tiles).toEqual(lanes(w.tiles));
      expect(layout.lanes.map((l) => l.tile)).toEqual(lanes(w.tiles));
      expect(layout.lanes.map((l) => l.in)).toEqual(lanes(w.ins));
      expect(layout.lanes.map((l) => l.out)).toEqual(lanes(w.outs));
      expect(layout.flow).toEqual(DIRS[rot]);
    }
  });

  it("the items inside come with their lane and how far along they are", () => {
    expect(insideItems([])).toEqual([]);
    expect(
      insideItems([
        ["coal", NODE_TICKS],
        ["stone", NODE_TICKS / 2],
      ]),
    ).toEqual([
      { item: "coal", from: 0, to: 0, lane: 0, progress: 1 },
      { item: "stone", from: 1, to: 1, lane: 1, progress: 0.5 },
    ]);
    expect(insideItems([["coal", -3]])[0]?.progress).toBe(0); // never behind its back edge
  });
});

describe("arm art", () => {
  it("a looping arm outside a day (rate 0) stands at the back whatever its offset", () => {
    for (const offset of [0, 7, 19, 29]) expect(armLoop(123, 0, 15, offset)).toBe(0);
    expect(armLoop(123, 1, 15, 7)).toBeGreaterThan(0);
  });

  it("draws four different turns", () => {
    const drawn = [0, 1, 2, 3].map((rot) => recorded((c) => drawArm(c, rot, 0)));
    for (const d of drawn) expect(d.length).toBeGreaterThan(100);
    expect(new Set(drawn).size).toBe(4);
  });

  it("every frame of the swing draws, and the frames differ along the swing", () => {
    const frames = Array.from({ length: ARM_FRAMES + 1 }, (_, f) =>
      recorded((c) => drawArm(c, 0, f / ARM_FRAMES)),
    );
    expect(new Set(frames).size).toBeGreaterThan(ARM_FRAMES / 2);
  });

  it("idle faces the grab side: the hand is over the tile behind, low and open", () => {
    for (const rot of [0, 1, 2, 3]) {
      // behind is the opposite direction of the turn
      const dir = DIRS[rot] as number[];
      expect(side(armHand(rot, 0))).toEqual([-(dir[0] as number) + 0, -(dir[1] as number) + 0]);
      expect(armPose(rot, 0).open).toBe(1);
    }
  });

  it("at the half way mark the hand is over the front tile, low, with the claw closed on the item", () => {
    for (const rot of [0, 1, 2, 3]) {
      expect(side(armHand(rot, 0.5))).toEqual(DIRS[rot]);
      expect(armPose(rot, 0.5).open).toBe(0);
    }
  });

  it("lifts the hand in between and lowers it at both ends; closes on the grab and opens on the release", () => {
    const low = armPose(0, 0).hand;
    expect(armPose(0, 0.25).hand).toBeGreaterThan(low + 10);
    expect(armPose(0, 0.5).hand).toBeCloseTo(low, 5);
    expect(armPose(0, 0.75).hand).toBeGreaterThan(low + 10);
    expect(armPose(0, 1).hand).toBeCloseTo(low, 5);
    expect(armPose(0, 0.1).open).toBe(0);
    expect(armPose(0, 0.9).open).toBe(1);
  });

  it("the swing back retraces the swing out", () => {
    expect(armPose(1, 0.3).yaw).toBeCloseTo(armPose(1, 0.7).yaw, 9);
    expect(armPose(1, 0.3).hand).toBeCloseTo(armPose(1, 0.7).hand, 9);
  });
});

describe("the swing position of a picture", () => {
  it("idle is the start and waiting is half way", () => {
    expect(armCycle(0, 100, 130, 1, 15)).toBe(0);
    expect(armCycle(2, 100, 130, 1, 15)).toBe(0.5);
  });

  it("swinging out runs 0 to 0.5 and swinging back 0.5 to 1 over `swingTicks`", () => {
    expect(armCycle(1, 100, 100, 1, 15)).toBe(0);
    expect(armCycle(1, 100, 107.5, 1, 15)).toBeCloseTo(0.25, 9);
    expect(armCycle(1, 100, 115, 1, 15)).toBeCloseTo(0.5, 9);
    expect(armCycle(1, 100, 200, 1, 15)).toBeCloseTo(0.5, 9); // never past the front before the host says so
    expect(armCycle(3, 100, 100, 1, 15)).toBeCloseTo(0.5, 9);
    expect(armCycle(3, 100, 115, 1, 15)).toBeCloseTo(1, 9);
  });

  it("runs faster at a cheat rate above 1", () => {
    expect(armCycle(1, 100, 101.5, 10, 15)).toBeCloseTo(0.5, 9);
    expect(armCycle(1, 100, 103, 5, 15)).toBeCloseTo(0.5, 9);
  });

  it("a frame is the nearest of ARM_FRAMES + 1", () => {
    expect(armFrame(0)).toBe(0);
    expect(armFrame(0.5)).toBe(ARM_FRAMES / 2);
    expect(armFrame(1)).toBe(ARM_FRAMES);
    expect(armFrame(2)).toBe(ARM_FRAMES);
  });
});
