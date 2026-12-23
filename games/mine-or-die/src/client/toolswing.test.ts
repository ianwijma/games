/**
 * How a tool shows that it works (3B, d294), on the page: the figure swings twice as fast while the
 * row says `FLAG_TOOL`, without a jump of the pose when the bit turns on or off, for a seat and a bot;
 * and the line the item tip gets for a tool and for a sapling.
 */
import { describe, expect, it } from "vitest";
import { swingPose } from "../art/figure";
import { snapshotOf } from "../sync";
import { createRig } from "../testing";
import { TUNING } from "../tuning";
import { FLAG_TOOL, type Snapshot } from "../types";
import { type Frame, readPlayers } from "./model";
import { type Motion, poseOf, type ScenePlayer, SWING_FRAME_MS, stepMotion } from "./render";
import { TIP_HINT_MS, TIP_MS, tipHint, tipMs, tipText } from "./slots";

const motion = (): Motion => ({
  x: 0,
  y: 0,
  phase: 0,
  movedAt: -1e9,
  seen: false,
  at: Number.NEGATIVE_INFINITY,
  extra: 0,
});
const working = (over: Partial<ScenePlayer> = {}): ScenePlayer => ({
  seat: 0,
  x: 5.5,
  y: 5.5,
  face: 0,
  working: true,
  job: 2,
  progress: 0.4,
  colour: "#e04040",
  ...over,
});

/** The swing's clock now: the page's, and what the tool has added to it. */
const clockOf = (m: Motion, now: number): number => now + m.extra;

describe("the swing with a tool", () => {
  it("runs twice as fast with the tool, as fast as before without", () => {
    const frames = (tool: boolean): number => {
      const m = motion();
      const seen = new Set<number>();
      let changes = 0;
      let last = -1;
      for (let now = 0; now <= 4_000; now += 16) {
        stepMotion(m, 5.5, 5.5, now, tool);
        const pose = poseOf(working(), m, now);
        seen.add(pose);
        if (pose !== last) changes++;
        last = pose;
      }
      expect(seen.size).toBe(4);
      return changes;
    };
    const bare = frames(false);
    const tooled = frames(true);
    // Four seconds of 110 ms frames: about 36 changes by hand, about twice that with the tool.
    expect(bare).toBeGreaterThanOrEqual(35);
    expect(bare).toBeLessThanOrEqual(37);
    expect(tooled / bare).toBeGreaterThan(1.9);
    expect(tooled / bare).toBeLessThan(2.1);
  });

  it("does not jump when the tool turns on or off: the clock only gains time", () => {
    const m = motion();
    let now = 0;
    const step = (tool: boolean): number => {
      const before = clockOf(m, now);
      now += 16;
      stepMotion(m, 5.5, 5.5, now, tool);
      return clockOf(m, now) - before;
    };
    stepMotion(m, 5.5, 5.5, now);
    expect(step(false)).toBe(16);
    expect(step(true)).toBe(32); // on: this frame and the same again
    expect(step(true)).toBe(32);
    expect(step(false)).toBe(16); // off: back at the page's speed, from where it was
    expect(step(false)).toBe(16);
    // The pose is the swing's frame of that clock.
    const pose = poseOf(working(), m, now);
    expect(pose).toBe(swingPose(true, Math.floor(clockOf(m, now) / SWING_FRAME_MS) % 4));
  });

  it("a long gap (a sleeping tab) gives a pose in the cycle, not an overflow", () => {
    const m = motion();
    stepMotion(m, 5.5, 5.5, 0, true);
    stepMotion(m, 5.5, 5.5, 3_600_000, true);
    expect(m.extra).toBeGreaterThanOrEqual(0);
    expect(m.extra).toBeLessThan(SWING_FRAME_MS * 4);
  });
});

describe("the row's tool bit, read for the picture", () => {
  /** A frame of a round of one seat and one bot, the snapshot made by the game's own `snapshotOf`. */
  function framed(scratchTools: string[]): Frame {
    const rig = createRig(1);
    const id = rig.ids[0] as string;
    const head = rig.head;
    head.bots = { "bot-1": { ...(head.players[id] as object) } } as never;
    const snapshot: Snapshot = snapshotOf(head, { tools: new Set(scratchTools) });
    return {
      latest: { snapshot },
      shown: null,
      predicted: null,
      game: { seats: rig.ids, game: head },
    } as unknown as Frame;
  }

  it("a seat and a bot swing with the tool while their row says so, and not otherwise", () => {
    const rig = createRig(1);
    const id = rig.ids[0] as string;
    expect(readPlayers(framed([]), null).map((p) => p.tool)).toEqual([false, false]);
    expect(readPlayers(framed([id]), null).map((p) => p.tool)).toEqual([true, false]);
    expect(readPlayers(framed(["bot-1"]), null).map((p) => p.tool)).toEqual([false, true]);
    expect(FLAG_TOOL).toBe(32);
  });
});

describe("the tip of a tool and of a sapling", () => {
  it("says what each does, with the speed from the tuning, and nothing for the rest", () => {
    expect(tipHint({ item: "axe", n: 1 })).toBe(`Chops ${TUNING.toolSpeed}x faster`);
    expect(tipHint({ item: "pickaxe", n: 1 })).toBe(`Mines ${TUNING.toolSpeed}x faster`);
    expect(tipHint({ item: "sapling", n: 4 })).toBe("Tap the ground to plant");
    expect(tipHint({ item: "wood", n: 4 })).toBeNull();
    expect(tipHint(null)).toBeNull();
    // The name keeps its own line, without a count that is always one.
    expect(tipText({ item: "axe", n: 1 })).toBe("Axe");
    expect(tipText({ item: "pickaxe", n: 1 })).toBe("Pickaxe");
    expect(tipText({ item: "sapling", n: 2 })).toBe("Sapling ×2");
    expect(tipText({ item: "wood", n: 1 })).toBe("Wood ×1");
  });

  it("does not promise planting while the sheet is open", () => {
    const sapling = { item: "sapling", n: 4 } as const;
    expect(tipHint(sapling, true, 1)).toBe("Close the bag, then tap the ground");
    expect(tipHint(sapling, true, 10)).toBe("Move it to the hotbar to plant");
    expect(tipHint(sapling, false, 10)).toBe("Tap the ground to plant");
    // A tool works from any slot, so its line is the same with the sheet open.
    expect(tipHint({ item: "axe", n: 1 }, true, 10)).toBe(`Chops ${TUNING.toolSpeed}x faster`);
  });

  it("stays longer when there is a second line to read", () => {
    expect(tipMs({ item: "axe", n: 1 })).toBe(TIP_HINT_MS);
    expect(tipMs({ item: "sapling", n: 4 })).toBe(TIP_HINT_MS);
    expect(tipMs({ item: "wood", n: 4 })).toBe(TIP_MS);
    expect(TIP_HINT_MS).toBeGreaterThan(TIP_MS);
  });
});
