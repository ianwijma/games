import { describe, expect, it } from "vitest";
import { createViewer, FOV } from "./fov";

/** One wall, 1 wide and 10 tall, 5 units in front of a viewer at (10, 10) who looks along +x. */
const map = { walls: [{ x: 15, y: 5, w: 1, h: 10 }] };
const me = { x: 10, y: 10 };

const at = (dist: number, angle: number) => ({
  x: me.x + Math.cos(angle) * dist,
  y: me.y + Math.sin(angle) * dist,
});

describe("field of view", () => {
  it("sees along the aim and not behind a wall", () => {
    const v = createViewer(map, me, 0, "pea-pistol");
    expect(v.canSee({ x: 14, y: 10 })).toBe(true);
    expect(v.canSee({ x: 20, y: 10 })).toBe(false);
    // Around the end of the wall, inside the cone, is open again.
    const open = createViewer({ walls: [{ x: 15, y: 9, w: 1, h: 2 }] }, me, 0, null);
    expect(open.canSee({ x: 20, y: 10 })).toBe(false);
    expect(open.canSee({ x: 20, y: 5 })).toBe(true);
  });

  it("sees everything inside the near circle, also behind the viewer", () => {
    const v = createViewer(map, me, 0, null);
    expect(v.canSee({ x: 8, y: 10 })).toBe(true);
    expect(v.canSee(at(FOV.near - 0.1, Math.PI * 0.9))).toBe(true);
    expect(v.canSee(at(FOV.near + 1.5, Math.PI))).toBe(false);
  });

  it("includes the cone edge and a circle that overlaps it", () => {
    const v = createViewer({ walls: [] }, me, 0, null);
    expect(v.canSee(at(10, FOV.half - 0.01))).toBe(true);
    expect(v.canSee(at(10, FOV.half + 0.05))).toBe(false);
    // 10 * sin(0.05) = 0.5 beyond the edge: a token of radius 1 shows its near flank.
    expect(v.canSee(at(10, FOV.half + 0.05), 1)).toBe(true);
    // The cone is also cut off at its range.
    expect(v.canSee(at(FOV.range + 1, 0))).toBe(false);
  });

  it("is longer and narrower with the Longshot", () => {
    const plain = createViewer({ walls: [] }, me, 0, "pea-pistol");
    const long = createViewer({ walls: [] }, me, 0, 4);
    const far = at(25, 0);
    expect(plain.canSee(far)).toBe(false);
    expect(long.canSee(far)).toBe(true);
    const wide = at(12, 0.4);
    expect(plain.canSee(wide)).toBe(true);
    expect(long.canSee(wide)).toBe(false);
    expect(long.half).toBeLessThan(plain.half);
    expect(long.range).toBeGreaterThan(plain.range);
  });

  it("reports an enemy fully behind a wall as not visible", () => {
    const v = createViewer(map, me, 0, "pea-pistol");
    const enemy = { x: 19, y: 10 };
    expect(v.canSee(enemy)).toBe(false);
    // Even a whole token width of it is hidden: the wall is ten tall.
    expect(v.canSee(enemy, 0.5)).toBe(false);
    // ...and it is outside the fog polygon too.
    for (const p of v.polygon) {
      if (Math.abs(p.y - 10) < 0.5) expect(p.x).toBeLessThanOrEqual(15.01);
    }
  });

  it("builds a polygon that covers the cone and stops at the near circle behind", () => {
    const v = createViewer({ walls: [] }, me, 0, null);
    const poly = v.polygon;
    expect(poly.length).toBeGreaterThan(50);
    const dist = (p: { x: number; y: number }) => Math.hypot(p.x - me.x, p.y - me.y);
    expect(Math.max(...poly.map(dist))).toBeCloseTo(FOV.range, 5);
    const behind = poly.filter((p) => p.x < me.x - 1);
    for (const p of behind) expect(dist(p)).toBeCloseTo(FOV.near, 5);
    // Cached: the same array comes back.
    expect(v.polygon).toBe(poly);
  });
});
