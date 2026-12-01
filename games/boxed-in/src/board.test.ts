import { describe, expect, it } from "vitest";
import { board } from "./rules/board";
import type { Rect } from "./rules/map";
import { pointInPolygon } from "./rules/world";

const inWall = (x: number, y: number) =>
  board.walls.some((w: Rect) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h);
const inside = (p: { x: number; y: number }) => pointInPolygon(board.outline, p.x, p.y);

/** Flood fill on a 0.5-unit grid from `from`; walls are grown by a token radius of 0.5. */
function flood(from: { x: number; y: number }) {
  const S = 0.5;
  const nx = Math.ceil(board.width / S);
  const ny = Math.ceil(board.height / S);
  const free = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (pointInPolygon(board.outline, (i + 0.5) * S, (j + 0.5) * S)) free[j * nx + i] = 1;
    }
  }
  for (const w of board.walls) {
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

describe("the board (A3)", () => {
  it("has the two far corners 340 to 380 units apart, both on the board", () => {
    const [a, b] = board.corners;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    expect(d).toBeGreaterThanOrEqual(340);
    expect(d).toBeLessThanOrEqual(380);
    expect(d / 4).toBeGreaterThanOrEqual(85);
    expect(d / 4).toBeLessThanOrEqual(95);
    for (const c of [a, b]) {
      expect(inside(c)).toBe(true);
      expect(inWall(c.x, c.y)).toBe(false);
    }
  });

  it("has the right counts", () => {
    expect(board.towns.length).toBeGreaterThanOrEqual(5);
    expect(board.towns.length).toBeLessThanOrEqual(6);
    expect(board.lootSpots.length).toBeGreaterThanOrEqual(220);
    expect(board.lootSpots.length).toBeLessThanOrEqual(260);
    expect(board.dropPaths.length).toBeGreaterThanOrEqual(4);
    expect(board.dropPaths.length).toBeLessThanOrEqual(6);
    for (const t of board.towns) {
      const n = board.walls.filter(
        (w) => (w.kind ?? "building") === "building" && Math.hypot(w.x - t.x, w.y - t.y) < t.r + 4,
      ).length;
      expect(n).toBeGreaterThanOrEqual(10);
    }
  });

  it("keeps walls inside the outline", () => {
    for (const w of board.walls) {
      for (const [x, y] of [
        [w.x, w.y],
        [w.x + w.w, w.y],
        [w.x, w.y + w.h],
        [w.x + w.w, w.y + w.h],
      ] as const) {
        expect(pointInPolygon(board.outline, x, y)).toBe(true);
      }
    }
  });

  it("keeps loot, corners and drop path ends off walls and on the board", () => {
    const points = [
      ...board.lootSpots,
      ...board.corners,
      ...board.dropPaths.flatMap((d) => [d.from, d.to]),
    ];
    for (const p of points) {
      expect(inside(p)).toBe(true);
      expect(inWall(p.x, p.y)).toBe(false);
    }
  });

  it("lets a token walk from one corner to every town, loot spot and drop path end", () => {
    const reach = flood(board.corners[0]);
    expect(reach(board.corners[1])).toBe(true);
    for (const p of board.lootSpots) expect(reach(p)).toBe(true);
    for (const d of board.dropPaths) {
      expect(reach(d.from)).toBe(true);
      expect(reach(d.to)).toBe(true);
    }
    for (const t of board.towns) {
      const near = board.lootSpots.filter((l) => Math.hypot(l.x - t.x, l.y - t.y) <= t.r);
      expect(near.length).toBeGreaterThan(0);
      expect(near.every(reach)).toBe(true);
    }
  });
});
