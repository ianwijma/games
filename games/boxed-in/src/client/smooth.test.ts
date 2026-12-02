import { describe, expect, test } from "vitest";
import { mapById } from "../rules/world";
import { FIRE_PULL } from "./bindings";
import { followThumb, readStick, STICK_RADIUS } from "./input-touch";
import { createPoseSmoother, pointerAim } from "./smooth";

const map = mapById("test");
const STEP_MS = 1000 / 60;

describe("pose smoother", () => {
  test("steady input moves evenly every 60 Hz frame, not in 0/step/0/step jumps", () => {
    const s = createPoseSmoother(map);
    let px = 10;
    const py = 10;
    s.update(STEP_MS, 0, 0, { x: px, y: py });
    const steps: number[] = [];
    let prev = 10;
    for (let f = 0; f < 60; f++) {
      // The prediction advances in whole 30 Hz steps (every other frame), 4/30 per step.
      if (f % 2 === 0) px += 4 / 30;
      const p = s.update(STEP_MS, 1, 0, { x: px, y: py });
      steps.push(p.x - prev);
      prev = p.x;
    }
    const walk = steps.slice(10);
    expect(Math.min(...walk)).toBeGreaterThan(0.05);
    expect(Math.max(...walk) - Math.min(...walk)).toBeLessThan(0.03);
  });

  test("a 0.133 correction decays below 0.01 within 250 ms", () => {
    const s = createPoseSmoother(map);
    s.update(STEP_MS, 0, 0, { x: 10, y: 10 });
    let p = s.update(STEP_MS, 0, 0, { x: 10.133, y: 10 });
    expect(10.133 - p.x).toBeGreaterThan(0.01);
    for (let t = STEP_MS; t < 250; t += STEP_MS) p = s.update(STEP_MS, 0, 0, { x: 10.133, y: 10 });
    expect(Math.abs(10.133 - p.x)).toBeLessThan(0.01);
  });

  test("a jump over one token snaps", () => {
    const s = createPoseSmoother(map);
    s.update(STEP_MS, 0, 0, { x: 10, y: 10 });
    const p = s.update(STEP_MS, 0, 0, { x: 14, y: 12 });
    expect(p.x).toBe(14);
    expect(p.y).toBe(12);
  });

  test("walls still block the visual position", () => {
    const s = createPoseSmoother(map);
    const start = { x: 10, y: 10 };
    s.update(STEP_MS, 0, 0, start);
    // Hold a move for a long time with the prediction not following: stays within one token.
    let p = start as { x: number; y: number };
    for (let i = 0; i < 600; i++) p = s.update(STEP_MS, 1, 0, start);
    expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeLessThanOrEqual(1);
    expect(p.x).toBeLessThanOrEqual(map.width);
  });
});

describe("pointerAim", () => {
  test("depends on the screen centre only, not the world position", () => {
    const a = pointerAim(300, 200, 200, 200);
    expect(a).toBeCloseTo(0);
    // Same pointer and centre: world position is not an input, so the aim cannot change.
    expect(pointerAim(300, 200, 200, 200)).toBe(a);
    expect(pointerAim(200, 300, 200, 200)).toBeCloseTo(Math.PI / 2);
  });

  test("null inside the dead zone", () => {
    expect(pointerAim(202, 200, 200, 200, 4)).toBeNull();
  });
});

describe("touch stick", () => {
  const R = STICK_RADIUS;
  test("dead-zone edge reads zero, just past it reads a little", () => {
    expect(readStick(0, 0, R * 0.149, 0).x).toBe(0);
    const r = readStick(0, 0, R * 0.16, 0);
    expect(r.x).toBeGreaterThan(0);
    expect(r.x).toBeLessThan(0.05);
  });

  test("fire edge: 60% of the radius", () => {
    expect(FIRE_PULL).toBe(0.6);
    expect(readStick(0, 0, R * FIRE_PULL, 0).pull).toBeCloseTo(0.6);
    expect(readStick(0, 0, 0, R * 1.5).pull).toBe(1);
  });

  test("the origin follows a thumb that goes past the rim", () => {
    expect(followThumb(0, 0, R * 0.9, 0)).toEqual([0, 0]);
    const [ox, oy] = followThumb(0, 0, R * 2, 0);
    expect(ox).toBeCloseTo(R);
    expect(oy).toBeCloseTo(0);
    // The thumb is then exactly on the rim: full pull, no jump of direction.
    expect(readStick(ox, oy, R * 2, 0).pull).toBeCloseTo(1);
  });
});
