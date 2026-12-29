import { describe, expect, it } from "vitest";
import * as animals from "../animals";
import { toyShape } from "./drawer";
import { depthOf, flowing, type Skin, slab } from "./surface";

/** Every triangle has to look outside, or it is not drawn and you see the other side of the toy. */
function looksOut({ points, triangles }: Skin) {
  const get = (i: number, from: number) => points.slice(i * 6 + from, i * 6 + from + 3);
  let wrong = 0;
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => get(triangles[t + k] as number, 0)) as number[][];
    const minus = (p: number[]) => p.map((v, i) => v - ((a as number[])[i] as number));
    const [u, v] = [minus(b as number[]), minus(c as number[])] as [number[], number[]];
    const [ux = 0, uy = 0, uz = 0] = u;
    const [vx = 0, vy = 0, vz = 0] = v;
    const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (Math.hypot(...cross) < 1e-6) continue;
    const normal = get(triangles[t] as number, 3);
    if (cross.reduce((sum, k, i) => sum + k * (normal[i] as number), 0) < 0) wrong++;
  }
  return wrong / (triangles.length / 3);
}

describe("the skin of a toy", () => {
  it("looks outside, for a ball, a rod, and limbs that flow over into each other", () => {
    const ball = { a: [1, 2, 3], r: 2 } as const;
    const rod = { a: [0, 0, 0], b: [3, 4, 0], r: 0.8 } as const;
    expect(looksOut(flowing([ball]))).toBe(0);
    expect(looksOut(flowing([rod]))).toBe(0);
    // At a sharp fold a tiny one may lie the other way.
    expect(looksOut(flowing([ball, rod]))).toBeLessThan(0.01);
  });

  it("looks outside for a block too, and is as big as it says", () => {
    const at = [1, 2, 3] as const;
    const box = slab({ at, size: [10, 6, 4], r: 0.8 });
    expect(looksOut(box)).toBe(0);
    expect(looksOut(slab({ at, size: [3, 9, 2], r: 1, lean: 0.6 }))).toBe(0);
    for (const [k, size] of [10, 6, 4].entries()) {
      const all = box.points.filter((_, i) => i % 6 === k);
      expect(Math.max(...all) - (at[k] as number)).toBeCloseTo(size / 2);
      expect(Math.min(...all) - (at[k] as number)).toBeCloseTo(-size / 2);
    }
    // Leaning to the left, its top is on the left.
    const { points } = slab({ at: [0, 0, 0], size: [1, 20, 1], r: 0.4, lean: 0.3 });
    const top = [...points.keys()].filter((i) => i % 6 === 1 && (points[i] as number) > 9);
    expect(top.length).toBeGreaterThan(0);
    for (const i of top) expect(points[i - 1]).toBeLessThan(-2);
  });

  it("lies where the physics have it", () => {
    for (const { shape } of Object.values(animals)) {
      const { points } = flowing(shape.limbs);
      const depth = depthOf(shape.limbs);
      for (let i = 0; i < points.length; i += 6) {
        const [x, y, z] = points.slice(i, i + 3) as [number, number, number];
        expect(Math.abs(depth(x, y, z))).toBeLessThan(0.06);
      }
    }
  });

  it("fits in one call to the graphics card, for every animal", () => {
    for (const animal of Object.values(animals)) {
      const { pieces } = animal.look({ main: "#aa5500", light: "#ffffff" });
      const { vertices, indices } = toyShape(pieces);
      expect(vertices.length / 14).toBeLessThan(65_536);
      expect(Math.max(...indices.slice(-30))).toBeLessThan(vertices.length / 14);
      expect(vertices.every(Number.isFinite)).toBe(true);
    }
  });

  it("keeps every toy within the 14 cm that the engine counts on", () => {
    for (const { shape } of Object.values(animals)) {
      for (const { a, b = a, r } of shape.limbs) {
        for (const p of [a, b]) expect(Math.hypot(...p) + r).toBeLessThanOrEqual(14);
      }
    }
  });
});
