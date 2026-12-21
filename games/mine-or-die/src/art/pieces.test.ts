/** The splitter and arm art: every turn draws, the turns differ, and the swing runs as described. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NODE_TICKS } from "../tuning";
import { ARM_FRAMES, armCycle, armFrame, armHand, armPose, drawArm } from "./arm";
import type { Ctx } from "./draw";
import { drawSplitter, insideItems, splitterLayout } from "./pieces";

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

describe("splitter art (a placeholder: what the final art is drawn from)", () => {
  it("draws four different turns", () => {
    const drawn = [0, 1, 2, 3].map((rot) => recorded((c) => drawSplitter(c, rot)));
    for (const d of drawn) expect(d.length).toBeGreaterThan(100);
    expect(new Set(drawn).size).toBe(4);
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
      { item: "coal", lane: 0, progress: 1 },
      { item: "stone", lane: 1, progress: 0.5 },
    ]);
    expect(insideItems([["coal", -3]])[0]?.progress).toBe(0); // never behind its back edge
  });
});

describe("arm art", () => {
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
