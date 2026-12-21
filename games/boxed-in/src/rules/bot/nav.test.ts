import { describe, expect, it } from "vitest";
import { board } from "../board";
import type { MapData } from "../map";
import { testMap } from "../map";
import { walk } from "../movement";
import { isFree, pointInPolygon } from "../world";
import { nearestWalkable, routeLength, steer } from "./nav";

/** Flood fill on a 0.5-unit grid (walls grown by a token radius): which points connect to `from`. */
function flood(map: MapData, from: { x: number; y: number }) {
  const S = 0.5;
  const nx = Math.ceil(map.width / S);
  const ny = Math.ceil(map.height / S);
  const free = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (pointInPolygon(map.outline, (i + 0.5) * S, (j + 0.5) * S)) free[j * nx + i] = 1;
    }
  }
  for (const w of map.walls) {
    const i0 = Math.max(0, Math.floor((w.x - 0.5) / S));
    const i1 = Math.min(nx - 1, Math.ceil((w.x + w.w + 0.5) / S));
    const j0 = Math.max(0, Math.floor((w.y - 0.5) / S));
    const j1 = Math.min(ny - 1, Math.ceil((w.y + w.h + 0.5) / S));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const cx = (i + 0.5) * S;
        const cy = (j + 0.5) * S;
        if (cx > w.x - 0.5 && cx < w.x + w.w + 0.5 && cy > w.y - 0.5 && cy < w.y + w.h + 0.5) {
          free[j * nx + i] = 0;
        }
      }
    }
  }
  const cell = (p: { x: number; y: number }) => Math.floor(p.y / S) * nx + Math.floor(p.x / S);
  const seen = new Uint8Array(nx * ny);
  const stack = [cell(from)];
  seen[stack[0] as number] = 1;
  while (stack.length > 0) {
    const c = stack.pop() as number;
    const i = c % nx;
    const j = (c - i) / nx;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const n = b * nx + a;
      if (free[n] && !seen[n]) {
        seen[n] = 1;
        stack.push(n);
      }
    }
  }
  return (p: { x: number; y: number }) => seen[cell(p)] === 1;
}

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function freePoint(map: MapData, rnd: () => number) {
  for (let k = 0; k < 10000; k++) {
    const x = rnd() * map.width;
    const y = rnd() * map.height;
    if (isFree(map, x, y)) return { x, y };
  }
  throw new Error("no free point");
}

/** Walks with `steer` + the real `walk()`; returns the ticks used, or -1 when it never arrived. */
function simulate(
  map: MapData,
  a: { x: number; y: number },
  b: { x: number; y: number },
  max: number,
) {
  let x = a.x;
  let y = a.y;
  for (let t = 0; t < max; t++) {
    if (Math.hypot(b.x - x, b.y - y) < 1) return t;
    const [mx, my] = steer(map, x, y, b.x, b.y);
    if (mx === 0 && my === 0) return Math.hypot(b.x - x, b.y - y) < 1 ? t : -1;
    [x, y] = walk(map, x, y, mx, my);
  }
  return Math.hypot(b.x - x, b.y - y) < 1 ? max : -1;
}

function check(map: MapData, seed: number, pairs: number, maxDist: number) {
  const rnd = lcg(seed);
  const failed: string[] = [];
  let tested = 0;
  for (let n = 0; n < pairs * 6 && tested < pairs; n++) {
    const a = freePoint(map, rnd);
    const b = freePoint(map, rnd);
    if (Math.hypot(a.x - b.x, a.y - b.y) > maxDist) continue;
    if (!flood(map, a)(b)) continue;
    tested++;
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const ticks = simulate(map, a, b, Math.ceil((dist * 6 + 100) / 0.1333));
    if (ticks < 0)
      failed.push(`${a.x.toFixed(1)},${a.y.toFixed(1)} -> ${b.x.toFixed(1)},${b.y.toFixed(1)}`);
  }
  return { tested, failed };
}

describe("bot navigation", () => {
  it("steers straight when the way is free", () => {
    const [mx, my] = steer(testMap, 5, 5, 15, 5);
    expect(mx).toBeCloseTo(1);
    expect(my).toBeCloseTo(0);
    const [dx, dy] = steer(testMap, 5, 5, 11, 13);
    expect(dx).toBeCloseTo(0.6);
    expect(dy).toBeCloseTo(0.8);
    expect(routeLength(testMap, 5, 5, 15, 5)).toBeCloseTo(10);
  });

  it("stops when arrived", () => {
    expect(steer(testMap, 5, 5, 5.3, 5)).toEqual([0, 0]);
    expect(steer(testMap, 5, 5, 6, 5, 1.5)).toEqual([0, 0]);
  });

  it("goes around a wall instead of into it", () => {
    // The wall x 40..42, y 10..30 is between these two.
    const [mx, my] = steer(testMap, 36, 20, 46, 20);
    expect(Math.hypot(mx, my)).toBeCloseTo(1);
    expect(my).not.toBeCloseTo(0, 1);
    expect(routeLength(testMap, 36, 20, 46, 20)).toBeGreaterThan(10);
  });

  it("walks the test map between random points", () => {
    const { tested, failed } = check(testMap, 7, 40, 80);
    expect(tested).toBeGreaterThan(20);
    expect(failed).toEqual([]);
  });

  it("walks the board between random points", () => {
    const { tested, failed } = check(board, 11, 30, 70);
    expect(tested).toBeGreaterThan(15);
    expect(failed).toEqual([]);
    // About 1 s alone, but over 5 s on a CI runner busy with every package's tests at once.
  }, 30_000);

  it("walks across the whole board", () => {
    const [a, b] = board.corners;
    const t = simulate(board, a, b, 9000);
    expect(t).toBeGreaterThan(0);
  });

  it("reports unreachable goals", () => {
    // Inside the outline but outside the board is unreachable: a point off the cut corner.
    expect(steer(testMap, 5, 5, 59, 59)).not.toEqual([0, 0]); // snapped to the nearest walkable point
    const walled: MapData = {
      ...testMap,
      id: "test",
      walls: [
        ...testMap.walls,
        { x: 2, y: 46, w: 8, h: 1 },
        { x: 2, y: 53, w: 8, h: 1 },
        { x: 2, y: 46, w: 1, h: 7 },
        { x: 9, y: 46, w: 1, h: 7 },
      ],
    };
    // (6, 50) is boxed in by the four walls above.
    expect(steer(walled, 30, 5, 6, 50)).toEqual([0, 0]);
    expect(routeLength(walled, 30, 5, 6, 50)).toBe(Number.POSITIVE_INFINITY);
  });

  it("moves a goal inside a wall to a walkable point", () => {
    const [x, y] = nearestWalkable(testMap, 25, 22);
    expect(isFree(testMap, x, y)).toBe(true);
    expect(nearestWalkable(testMap, 5, 5)).toEqual([5, 5]);
    // Walking to the middle of a wall ends next to it.
    expect(simulate(testMap, { x: 5, y: 5 }, { x: x, y: y }, 2000)).toBeGreaterThan(0);
  });

  it("is quick when warm", () => {
    const rnd = lcg(3);
    const pts = Array.from({ length: 19 }, () => [freePoint(board, rnd), freePoint(board, rnd)]);
    for (const [a, b] of pts as [{ x: number; y: number }, { x: number; y: number }][]) {
      steer(board, a.x, a.y, b.x, b.y);
    }
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) {
      const [a, b] = pts[i % 19] as [{ x: number; y: number }, { x: number; y: number }];
      steer(board, a.x, a.y, b.x, b.y);
    }
    expect(performance.now() - t0).toBeLessThan(50);
  });
});
