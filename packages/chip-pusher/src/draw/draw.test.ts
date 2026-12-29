import { describe, expect, it } from "vitest";
import { fitCamera, sunMatrix } from "./camera";
import { light, type Point } from "./look";
import { createSeats } from "./pictures";
import { boxShape, cardShape, chipShape, crateShape, PIECE, type Shape, SIDE } from "./shapes";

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

/** Every triangle has to look outside, or it is not drawn. */
function looksOut({ vertices, indices }: Shape, each: number) {
  const get = (i: number, from: number) =>
    [0, 1, 2].map((k) => vertices[i * each + from + k] as number) as [number, number, number];
  const minus = (a: number[], b: number[]) => a.map((v, i) => v - (b[i] as number)) as number[];
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => indices[t + k] as number) as [number, number, number];
    const [u, v] = [minus(get(b, 0), get(a, 0)), minus(get(c, 0), get(a, 0))] as [
      [number, number, number],
      [number, number, number],
    ];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...cross);
    // Where a round edge has no room, triangles have no size.
    if (size < 1e-7) continue;
    const normal = get(a, 3);
    const out = cross.reduce((sum, k, i) => sum + (k / size) * (normal[i] as number), 0);
    expect(out).toBeGreaterThan(0.5);
  }
}

describe("the shapes", () => {
  it("makes a chip and a card that look outside, of the right size", () => {
    const chip = chipShape({ radius: 1.2, height: 0.19, bevel: 0.03 });
    looksOut(chip, PIECE);
    const card = cardShape({ width: 6.3, height: 0.1, long: 8.8 });
    looksOut(card, PIECE);
    const most = (shape: Shape, k: number) =>
      Math.max(...shape.vertices.filter((_, i) => i % PIECE === k));
    expect(most(chip, 0)).toBeCloseTo(1.2);
    expect(most(chip, 1)).toBeCloseTo(0.095);
    expect(most(card, 0)).toBeCloseTo(3.15);
    expect(most(card, 2)).toBeCloseTo(4.4);
  });

  it("makes a thick prize, with a place in the pictures for each of its sides", () => {
    const size = { width: 4, height: 3, long: 6 };
    const { vertices, indices } = crateShape(size, 0.15);
    looksOut({ vertices, indices }, PIECE);
    const points = Array.from({ length: vertices.length / PIECE }, (_, i) =>
      Array.from(vertices.subarray(i * PIECE, (i + 1) * PIECE)),
    ) as number[][];
    /** Which part of the picture, from above down, is on the side that looks this way. */
    const seen = (axis: 0 | 1 | 2, way: number, side: number) => {
      const own = points.filter((p) => p[8] === side && (p[3 + axis] as number) * way > 0.9);
      const down = own.map((p) => p[7] as number);
      return [Math.min(...down), Math.max(...down)].map((v) => +v.toFixed(1));
    };
    expect(seen(1, 1, SIDE.face)).toEqual([0, 1]);
    expect(seen(1, -1, SIDE.back)).toEqual([0, 1]);
    // The long sides have the upper half of their picture, the short ones the lower half.
    for (const way of [-1, 1]) {
      expect(seen(0, way, SIDE.around)).toEqual([0, 0.5]);
      expect(seen(2, way, SIDE.around)).toEqual([0.5, 1]);
    }
    // From the front you read the short side from left to right, and up is up.
    const at = (x: number, y: number) =>
      points
        .filter((p) => p[8] === SIDE.around && (p[5] as number) > 0.9)
        .reduce((a, b) => {
          const far = (p: number[]) => Math.hypot((p[0] as number) - x, (p[1] as number) - y);
          return far(a) < far(b) ? a : b;
        });
    expect(at(-2, 1.5)[6]).toBeLessThan(0.1);
    expect(at(2, 1.5)[6]).toBeGreaterThan(0.9);
    expect(at(2, 1.5)[7]).toBeLessThan(at(2, -1.5)[7] as number);
  });

  it("makes boxes, sharp and round", () => {
    for (const round of [0, 0.02, 0.5, 9]) {
      const vertices: number[] = [];
      const indices = boxShape([-3, 0, -1], [3, 2, 1], round, 0, (at, normal) =>
        vertices.push(...at, ...normal),
      );
      looksOut({ vertices: new Float32Array(vertices), indices: new Uint16Array(indices) }, 6);
      const xs = vertices.filter((_, i) => i % 6 === 0);
      expect(Math.max(...xs)).toBeCloseTo(3);
      expect(Math.min(...xs)).toBeCloseTo(-3);
    }
  });
});

describe("the faces of the cards", () => {
  it("paints a face once, and gives up the one that was gone longest", () => {
    const seats = createSeats(2);
    expect(seats.of(10)).toEqual({ layer: 1, fresh: true });
    expect(seats.of(11)).toEqual({ layer: 2, fresh: true });
    expect(seats.of(10)).toEqual({ layer: 1, fresh: false });
    // 11 was asked for longest ago.
    expect(seats.of(12)).toEqual({ layer: 2, fresh: true });
    expect(seats.of(10).fresh).toBe(false);
    expect(seats.of(11)).toEqual({ layer: 2, fresh: true });
  });
});

it("reads colours as light", () => {
  expect(light("#ffffff")).toEqual([1, 1, 1]);
  expect(light("#000000")).toEqual([0, 0, 0]);
  expect(light("#800000")[0]).toBeCloseTo(0.22, 2);
});
