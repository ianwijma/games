import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { canPlay, type Engine, loadEngine, POSE, type World } from "./engine";
import { about } from "./turn";

let engine: Engine;
beforeAll(async () => {
  expect(canPlay()).toBe(true);
  engine = await loadEngine(
    new Uint8Array(readFileSync(new URL("./engine.wasm", import.meta.url))),
  );
});
const floor = (world: World, bounce = 0.4) =>
  world.still({ at: [0, -5, 0], size: [400, 10, 400], grip: 0.4, bounce });
const die = { size: [2, 2, 2], round: 0.1, weight: 8, grip: 0.3, bounce: 0.4 } as const;
const frames = (world: World, many: number, each = () => {}) => {
  for (let i = 0; i < many; i++) {
    world.frame();
    each();
  }
};

describe("a world", () => {
  it("lets things fall until they lie on what stands still", () => {
    const world = engine.open();
    floor(world);
    expect(world.block({ ...die, at: [0, 9, 0], turn: about([1, 0, 1], 0.7) })).toBe(0);
    expect(world.ball({ at: [9, 6, 0], radius: 1.5, weight: 20, grip: 0.4, bounce: 0.5 })).toBe(1);
    frames(world, 240);
    const poses = world.poses();
    expect(poses).toHaveLength(2 * POSE);
    expect(poses[1]).toBeCloseTo(1, 1);
    expect(poses[POSE + 1]).toBeCloseTo(1.5, 1);
    // And they lie still.
    expect(Math.hypot(...poses.subarray(7, POSE))).toBeLessThan(0.05);
  });

  it("says what hit what, where and how hard", () => {
    const world = engine.open();
    floor(world);
    const wall = world.still({ at: [15, 0, 0], size: [10, 40, 40], grip: 0.4, bounce: 0.4 });
    const [a, b] = [world.block({ ...die, at: [0, 1, 0] }), world.block({ ...die, at: [5, 1, 0] })];
    frames(world, 30);
    world.kick(a, [160, 0, 0], [0, 0, 0]);
    const heard: World["knocks"][number][] = [];
    frames(world, 60, () => heard.push(...world.knocks));
    const [first] = heard;
    expect(first).toMatchObject({ thing: a, other: { thing: b } });
    expect(first?.speed).toBeGreaterThan(100);
    expect(first?.at[0]).toBeCloseTo(4, 0);
    // The second one goes on to the wall.
    expect(heard.some((k) => k.thing === b && "still" in k.other && k.other.still === wall)).toBe(
      true,
    );
  });

  it("is the same for the same calls, also when you look four times as often", () => {
    const run = (parts: 1 | 4) => {
      const world = engine.open(parts);
      floor(world);
      const i = world.block({ ...die, at: [0, 8, 0], turn: about([0.3, 1, 0.2], 1) });
      world.kick(i, [140, 20, -60], [4, -9, 22]);
      frames(world, 90 * parts);
      return [...world.poses()];
    };
    const one = run(1);
    expect(run(1)).toEqual(one);
    expect(run(4)).toEqual(one);
  });

  it("pushes at a place, so what is hit above its middle turns", () => {
    const world = engine.open();
    const i = world.block({ ...die, at: [0, 50, 0] });
    world.push(i, [0, 51, 0], [400, 0, 0]);
    world.frame();
    const p = world.poses();
    expect(p[7]).toBeCloseTo(50, 0);
    expect(p[12]).toBeLessThan(-20);
  });

  it("knows one world at a time, and forgets what is taken away", () => {
    const old = engine.open();
    const world = engine.open();
    expect(() => old.frame()).toThrow("gone");
    floor(world);
    const [low, high] = [
      world.block({ ...die, at: [0, 1, 0] }),
      world.block({ ...die, at: [0, 3.01, 0] }),
    ];
    frames(world, 30);
    world.remove(low);
    frames(world, 60);
    expect(world.poses()[high * POSE + 1]).toBeCloseTo(1, 1);
  });
});
