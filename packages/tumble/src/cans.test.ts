import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { type Engine, loadEngine, POSE, type World } from "./engine";
import type { Three } from "./turn";

let engine: Engine;
beforeAll(async () => {
  engine = await loadEngine(
    new Uint8Array(readFileSync(new URL("./engine.wasm", import.meta.url))),
  );
});
const TIN = { round: 0.3, hollow: true, grip: 0.35, bounce: 0.3, rolls: 0.012 } as const;
const DRINK = { ...TIN, wide: 6.6, high: 11.5, weight: 15 } as const;
const BALL = { radius: 4, weight: 120, grip: 0.5, bounce: 0.35, rolls: 0.02 } as const;
const frames = (world: World, many: number, each = (_: number) => {}) => {
  for (let i = 0; i < many; i++) {
    each(i);
    world.frame();
  }
};
/** The stall of the grey page: a floor, a cloth at the back, two sides, and a shelf with its top at 0. */
function stall(world: World) {
  world.still({ at: [0, -105, 0], size: [800, 30, 800], grip: 0.5, bounce: 0.3 });
  world.still({ at: [0, 90, -80], size: [800, 420, 40], grip: 0.6, bounce: 0.05 });
  world.still({ at: [-150, 90, 100], size: [40, 420, 600], grip: 0.6, bounce: 0.05 });
  world.still({ at: [150, 90, 100], size: [40, 420, 600], grip: 0.6, bounce: 0.05 });
  world.still({ at: [0, -1.5, 0], size: [92, 3, 28], grip: 0.35, bounce: 0.3 });
}
/** 21 cans: 6, 5, 4, 3, 2 and 1. */
const pyramid = (world: World) =>
  [6, 5, 4, 3, 2, 1].flatMap((n, row) =>
    Array.from({ length: n }, (_, i) =>
      world.can({
        ...DRINK,
        at: [(i - (n - 1) / 2) * (6.6 + 0.5), row * 11.5 + 11.5 / 2, 0],
      }),
    ),
  );
/** A ball from the shoulder of the player, that goes through this place. */
function throwTo(world: World, [x, y, z]: Three, speed = 1250) {
  const at: Three = [x * 0.3, 16, 200];
  const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
  const t = Math.hypot(dx, dz) / speed;
  const i = world.ball({ ...BALL, at });
  world.kick(i, [dx / t, (dy + 0.5 * 981 * t * t) / t, dz / t], [-14, 0, 0]);
  return i;
}

describe("cans", () => {
  it("fall as they did before, to the last bit", () => {
    const world = engine.open();
    stall(world);
    pyramid(world);
    frames(world, 300, (n) => {
      if (n === 60 || n === 90 || n === 120) throwTo(world, [(n - 90) / 3, 12, 3]);
    });
    const p = world.poses();
    const bits = new Uint32Array(p.buffer, p.byteOffset, p.length);
    const end = bits.reduce((h, v) => (Math.imul(h, 31) + v) >>> 0, 7).toString(16);
    // The owner played 788f54a0 on 2026-12-30: this engine gave it too, on their iPhone and here, until a fault was
    // mended that let a can on its rim spin faster by itself. The owner has not played this number yet. After that,
    // a change that is meant to feel different goes past the owner first.
    expect(end).toBe("4de75e8a");
  });

  it("come to rest, also when they spin on their rim", () => {
    const world = engine.open();
    world.still({ at: [0, -10, 0], size: [900, 20, 900], grip: 0.5, bounce: 0.3 });
    const can = world.can({
      ...DRINK,
      at: [0, 8, 0],
      turn: [0.35, 0, 0, Math.sqrt(1 - 0.35 ** 2)],
    });
    world.kick(can, [0, 0, 0], [0, 70, 0]);
    const turns = () => Math.hypot(...world.poses().subarray(can * POSE + 10, can * POSE + 13));
    let [was, most] = [turns(), 0];
    frames(world, 480, () => {
      most = Math.max(most, turns() - was);
      was = turns();
    });
    expect(turns()).toBeLessThan(0.5);
    // A knock against the floor may turn it faster for a moment. Nothing else may.
    expect(most).toBeLessThan(25);
  });

  it("stand until something hits them", () => {
    const world = engine.open();
    stall(world);
    const cans = pyramid(world);
    frames(world, 60);
    const was = [...world.poses()];
    frames(world, 600);
    const now = world.poses();
    for (const i of cans)
      for (const k of [0, 1, 2])
        expect(Math.abs((now[i * POSE + k] ?? 9) - (was[i * POSE + k] ?? 0))).toBeLessThan(0.005);
    expect(world.knocks).toHaveLength(0);
  });

  it("are not hit by a ball that only just misses them", () => {
    for (const speed of [800, 1250, 2300])
      for (const [aside, hits] of [
        [7.15, true],
        [7.45, false],
      ] as const) {
        const world = engine.open();
        stall(world);
        const can = world.can({ ...DRINK, at: [0, 5.75, 0] });
        frames(world, 20);
        const ball = world.ball({ ...BALL, at: [aside, 8, 45] });
        world.kick(ball, [0, 30, -speed], [0, 0, 0]);
        let hit = false;
        frames(world, 9, () => {
          hit ||= world.knocks.some((k) => "thing" in k.other);
        });
        const moved = Math.abs(world.poses()[can * POSE] ?? 0) > 0.05;
        expect([speed, aside, hit, moved]).toEqual([speed, aside, hits, hits]);
      }
  });

  it("are found by a line, standing and on their side", () => {
    const world = engine.open();
    const up = world.can({ ...DRINK, at: [0, 5.75, 0] });
    const down = world.can({
      ...{ ...DRINK, at: [30, 3.3, 0] as Three },
      turn: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    });
    const plank = world.block({
      ...{ at: [60, 1, 0], size: [20, 2, 10], round: 0.1 },
      ...{ weight: 300, grip: 0.4, bounce: 0.2 },
    });
    const ball = world.ball({ ...BALL, at: [90, 4, 0] });
    expect(world.line(up, [0, 6, 50], [0, 0, -1])).toBeCloseTo(46.7, 3);
    expect(world.line(up, [3.4, 6, 50], [0, 0, -1])).toBeNull();
    expect(world.line(up, [0, 30, 0], [0, -1, 0])).toBeCloseTo(18.5, 3);
    // Its bottom or its top comes first now.
    expect(world.line(down, [30, 3, 50], [0, 0, -1])).toBeCloseTo(44.25, 3);
    expect(world.line(plank, [60, 1, 50], [0, 0, -1])).toBeCloseTo(45, 3);
    expect(world.line(plank, [60, 2.1, 50], [0, 0, -1])).toBeNull();
    expect(world.line(ball, [90, 4, 50], [0, 0, -1])).toBeCloseTo(46, 3);
    expect(world.line(ball, [90, 4, 50], [0, 0, 1])).toBeNull();
    world.remove(up);
    expect(world.line(up, [0, 6, 50], [0, 0, -1])).toBeNull();
  });
});
