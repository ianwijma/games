import { describe, expect, it } from "vitest";
import { boxShape } from "./box";
import { aside, fitCamera, sunMatrix } from "./camera";
import { light, type Point, turned } from "./look";

const show: Point[] = [
  [-18, 25, -12],
  [18, 25, -12],
  [-19, 6, 13],
  [19, 6, 13],
  [0, -3, 35],
];

describe("the camera", () => {
  const screens = [
    { width: 360, height: 640, top: 56, bottom: 90 },
    { width: 390, height: 844, top: 56, bottom: 90 },
    { width: 844, height: 390, top: 50, bottom: 80 },
    { width: 1920, height: 1080 },
  ];
  for (const screen of screens) {
    it(`has everything in the picture at ${screen.width} by ${screen.height}`, () => {
      const camera = fitCamera({ tilt: [48, 62], wide: 0.24, show }, screen);
      for (const point of show) {
        const { x, y } = camera.onScreen(point);
        expect(x).toBeGreaterThanOrEqual(-0.5);
        expect(x).toBeLessThanOrEqual(screen.width + 0.5);
        expect(y).toBeGreaterThanOrEqual((screen.top ?? 0) - 0.5);
        expect(y).toBeLessThanOrEqual(screen.height - (screen.bottom ?? 0) + 0.5);
      }
    });
  }

  it("finds the place under a finger", () => {
    const camera = fitCamera({ tilt: 50, wide: 0.3, show }, { width: 390, height: 844 });
    for (const x of [-12, 0, 7.5]) {
      const on = camera.onScreen([x, 11, -8]);
      expect(camera.across(on.x, on.y, -8)).toBeCloseTo(x, 3);
    }
  });

  it("looks down more on a tall screen, and the table gets longer", () => {
    const long = (tilt: number | [number, number], height: number) => {
      const camera = fitCamera({ tilt, wide: 0.24, show }, { width: 390, height });
      return camera.onScreen([0, 0, 20]).y - camera.onScreen([0, 0, -11]).y;
    };
    expect(long([48, 62], 844)).toBeGreaterThan(long(48, 844) * 1.1);
    // Without space to spare there is nothing to win.
    expect(long([48, 62], 400)).toBeCloseTo(long(48, 400));
  });

  it("leans over to look from the side", () => {
    const screen = { width: 390, height: 844 };
    const straight = fitCamera({ tilt: 24, wide: 0.3, show }, screen);
    const right = aside(straight, 0.3, [0, 0, 0]);
    expect(right.eye[0]).toBeGreaterThan(20);
    expect(right.eye[1]).toBe(straight.eye[1]);
    // What is on the line stays. From the right, what is in front of it goes to the left.
    const x = (camera: typeof right, p: Point) => camera.onScreen(p).x;
    expect(x(right, [0, 5, 0])).toBeCloseTo(x(straight, [0, 5, 0]));
    expect(x(right, [0, 5, 15])).toBeLessThan(x(straight, [0, 5, 15]) - 10);
    // The numbers for the graphics card say the same.
    const at = (i: number) => right.matrix[i] as number;
    const p = [4, 9, -7] as const;
    const row = (r: number) => at(r) * p[0] + at(4 + r) * p[1] + at(8 + r) * p[2] + at(12 + r);
    expect(((row(0) / row(3) + 1) / 2) * screen.width).toBeCloseTo(x(right, p), 3);
  });

  it("sees everything from the sun", () => {
    const m = sunMatrix([-0.3, 1, 0.4], [-20, -10, -14], [20, 14, 35]);
    for (const x of [-20, 20])
      for (const y of [-10, 14])
        for (const z of [-14, 35])
          for (const r of [0, 1, 2]) {
            const at = (i: number) => m[i * 4 + r] as number;
            expect(Math.abs(at(0) * x + at(1) * y + at(2) * z + at(3))).toBeLessThanOrEqual(1.0001);
          }
  });
});

it("makes boxes, sharp and round, and every triangle looks outside", () => {
  for (const round of [0, 0.02, 0.5, 9]) {
    const at: Point[] = [];
    const normals: Point[] = [];
    const indices = boxShape([-3, 0, -1], [3, 2, 1], round, 0, (p, n) => {
      at.push([...p]);
      normals.push([...n]);
    });
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at[indices[t + k] as number]) as [Point, Point, Point];
      const minus = (p: Point): Point => [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
      const [u, v] = [minus(b), minus(c)];
      const cross = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      const size = Math.hypot(...cross);
      // Where a round edge has no room, triangles have no size.
      if (size < 1e-7) continue;
      const normal = normals[indices[t] as number] as Point;
      expect(
        cross.reduce((sum, k, i) => sum + (k / size) * (normal[i] as number), 0),
      ).toBeGreaterThan(0.5);
    }
    const xs = at.map(([x]) => x);
    expect(Math.max(...xs)).toBeCloseTo(3);
    expect(Math.min(...xs)).toBeCloseTo(-3);
  }
});

it("turns a box back and to the left", () => {
  const at = [0, 2, 3] as const;
  const close = (p: readonly number[], q: readonly number[]) => {
    for (const [k, v] of p.entries()) expect(v).toBeCloseTo(q[k] as number);
  };
  // A quarter back: what stood up lies to the back, and its front looks up.
  close(turned([5, 4, 3], { at, back: Math.PI / 2 }), [5, 2, 1]);
  close(turned([0, 0, 1], { at, back: Math.PI / 2 }, true), [0, 1, 0]);
  close(turned([0, 4, 3], { at, left: Math.PI / 2 }), [-2, 2, 3]);
  close(turned([1, 0, 0], { at, left: Math.PI / 2 }, true), [0, 1, 0]);
});

it("reads colours as light", () => {
  expect(light("#ffffff")).toEqual([1, 1, 1]);
  expect(light("#000000")).toEqual([0, 0, 0]);
  expect(light("#800000")[0]).toBeCloseTo(0.22, 2);
});
