/** Players are solid: they stop at each other, slide along each other, shove a little and part. */
import { describe, expect, it } from "vitest";
import { GROUND, generateTile, OVERLAY_TREE, WATER } from "./gen";
import { moveStep } from "./move";
import { predictFrom, snapshotOf } from "./sync";
import { createRig, type Rig } from "./testing";
import { TICK_RATE, TUNING } from "./tuning";
import type { Controls } from "./types";
import { isBlocked } from "./world";

const TOUCH = 2 * TUNING.playerRadius;
const SLACK = 1 / 128;
const STEP = TUNING.walkTilesPerSec / TICK_RATE;
const east: Controls = { x: 1, y: 0 };
const west: Controls = { x: -1, y: 0 };

function must<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw new Error("missing");
  return v;
}

const at = (rig: Rig, seat: number) => must(rig.state.players[must(rig.ids[seat])]);
const gap = (rig: Rig) => Math.hypot(at(rig, 0).x - at(rig, 1).x, at(rig, 0).y - at(rig, 1).y);

/** Open ground north-west of the pit: the start area holds nothing that blocks. */
function open(players = 2) {
  const rig = createRig(players);
  const c = rig.state.settings.side / 2;
  return { rig, c, y: c - 8.5 };
}

describe("players are solid", () => {
  it("cannot walk through a player who stands still", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 6, y);
    rig.place(1, c - 4, y);
    for (let i = 0; i < 150; i++) {
      rig.step([east]);
      expect(at(rig, 0).x).toBeLessThan(at(rig, 1).x);
      expect(gap(rig)).toBeGreaterThanOrEqual(TOUCH - SLACK);
    }
  });

  it("stops two players who walk head-on", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 6, y);
    rig.place(1, c - 3, y);
    for (let i = 0; i < 120; i++) {
      rig.step([east, west]);
      expect(at(rig, 0).x).toBeLessThan(at(rig, 1).x);
      expect(gap(rig)).toBeGreaterThanOrEqual(TOUCH - SLACK);
    }
  });

  it("slides along the body, keeping the sideways part of the step", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 4, y + 0.2);
    rig.place(1, c - 2.5, y);
    rig.run(40, [{ x: 1, y: 0.5 }]);
    expect(at(rig, 0).y).toBeGreaterThan(y + 0.5); // got round, instead of stopping dead
    expect(gap(rig)).toBeGreaterThanOrEqual(TOUCH - SLACK);
  });

  it("walking into someone shoves them slowly, never runs through", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 6, y);
    rig.place(1, c - 4, y);
    const from = at(rig, 1).x;
    rig.run(60, [east]);
    const pushed = at(rig, 1).x - from;
    const walked = at(rig, 0).x - (c - 6);
    expect(pushed).toBeGreaterThan(0.5);
    expect(walked).toBeLessThan(0.45 * 60 * STEP);
    expect(at(rig, 0).x).toBeLessThan(at(rig, 1).x);
  });

  it("a push never moves anyone into a blocked tile", () => {
    let found: { seed: number; x: number; y: number } | null = null;
    for (let seed = 1; seed < 200 && !found; seed++) {
      const settings = { side: 128, orePlenty: "normal" as const };
      for (let y = 2; y < 126 && !found; y++) {
        for (let x = 2; x < 126; x++) {
          const free = (tx: number) => {
            const t = generateTile(seed, tx, y, settings);
            return t.ground === GROUND && t.overlay !== OVERLAY_TREE;
          };
          if (free(x - 1) && free(x) && generateTile(seed, x + 1, y, settings).ground === WATER) {
            found = { seed, x, y };
            break;
          }
        }
      }
    }
    const { seed, x, y } = must(found);
    const rig = createRig(2, { seed });
    rig.place(1, x + 0.6, y + 0.5);
    rig.place(0, x - 0.2, y + 0.5);
    rig.run(90, [east]);
    expect(isBlocked(rig.state, x + 1, y)).toBe(true);
    for (const p of [at(rig, 0), at(rig, 1)]) {
      expect(p.x + TUNING.playerHalf).toBeLessThanOrEqual(x + 1);
    }
  });

  it("parts bodies that overlap within a few ticks", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 5, y);
    rig.place(1, c - 4.7, y + 0.1);
    rig.run(15);
    expect(gap(rig)).toBeGreaterThanOrEqual(TOUCH - SLACK);
  });

  it("parts bodies on exactly the same spot by seat order", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 5, y);
    rig.place(1, c - 5, y);
    rig.run(20);
    expect(gap(rig)).toBeGreaterThanOrEqual(TOUCH - SLACK);
    expect(at(rig, 0).x).toBeLessThan(at(rig, 1).x);
    expect(at(rig, 0).y).toBe(y);
  });

  it("parts the players who spawn together and walk in", () => {
    const rig = createRig(4);
    const c = rig.state.settings.side / 2;
    for (let seat = 0; seat < 4; seat++) rig.place(seat, c - 6, c - 8.5);
    rig.run(60); // four on one spot is the worst case: a line has to form
    for (let a = 0; a < 4; a++) {
      for (let b = a + 1; b < 4; b++) {
        const d = Math.hypot(at(rig, a).x - at(rig, b).x, at(rig, a).y - at(rig, b).y);
        expect(d).toBeGreaterThanOrEqual(TOUCH - 0.05);
      }
    }
  });

  it("stands still next to a player at rest: nobody drifts", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 5, y);
    rig.place(1, c - 5 + TOUCH, y);
    const before = [{ ...at(rig, 0) }, { ...at(rig, 1) }];
    rig.run(120);
    expect(at(rig, 0)).toEqual(before[0]);
    expect(at(rig, 1)).toEqual(before[1]);
    rig.place(1, c - 5 + 1.2, y + 0.3);
    const again = [{ ...at(rig, 0) }, { ...at(rig, 1) }];
    rig.run(120);
    expect(at(rig, 0)).toEqual(again[0]);
    expect(at(rig, 1)).toEqual(again[1]);
  });

  it("is deterministic", () => {
    const run = () => {
      const { rig, c, y } = open(3);
      rig.place(0, c - 6, y);
      rig.place(1, c - 4, y);
      rig.place(2, c - 4, y + 0.3);
      rig.run(80, [east, west, { x: 0.5, y: -0.5 }]);
      return [0, 1, 2].map((s) => ({ x: at(rig, s).x, y: at(rig, s).y }));
    };
    expect(run()).toEqual(run());
  });
});

describe("prediction among players", () => {
  it("a lone walker predicts exactly what the host does", () => {
    const { rig, c, y } = open(1);
    rig.place(0, c - 6, y);
    const snap = snapshotOf(rig.state);
    const list: Controls[] = Array.from({ length: 80 }, (_, i) => ({
      x: i < 40 ? 1 : -0.5,
      y: 0.25,
    }));
    for (const controls of list) rig.step([controls]);
    expect(predictFrom(snap, 0, list, rig.state)).toEqual({ x: at(rig, 0).x, y: at(rig, 0).y });
  });

  it("treats the others as static bodies and stops at them", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 6, y);
    rig.place(1, c - 4, y);
    const snap = snapshotOf(rig.state);
    const other = at(rig, 1);
    const list: Controls[] = Array.from({ length: 100 }, () => east);
    const predicted = must(predictFrom(snap, 0, list, rig.state));
    expect(predicted.x).toBeLessThan(other.x);
    expect(Math.hypot(predicted.x - other.x, predicted.y - other.y)).toBeGreaterThanOrEqual(
      TOUCH - SLACK,
    );
  });

  it("does not move a player who stands still beside someone", () => {
    const { rig, c, y } = open();
    rig.place(0, c - 6, y);
    rig.place(1, c - 6 + TOUCH, y);
    const snap = snapshotOf(rig.state);
    const pose = { x: at(rig, 0).x, y: at(rig, 0).y };
    const idle: Controls[] = Array.from({ length: 30 }, () => ({ x: 0, y: 0 }));
    expect(predictFrom(snap, 0, idle, rig.state)).toEqual(pose);
    const body = [{ x: pose.x + TOUCH, y: pose.y }];
    const next = moveStep(rig.state, { ...pose, face: 0 }, { x: 0, y: 0 }, body, -1);
    expect(next).toEqual({ ...pose, face: 0 });
  });
});
