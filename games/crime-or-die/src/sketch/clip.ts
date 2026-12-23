/// <reference path="./clipper-lib.d.ts" />
/**
 * Adding, subtracting and widening shapes. Works in whole centimetres, so every browser gets the same
 * answer. Only straight (miter) corners: the round ones of the library use `Math.sin`.
 */
import Lib, { type Path, type Paths } from "clipper-lib";
import { oriented, type Poly } from "../map/poly";
import type { Ring, Shape } from "./sketch";

export type { Paths };

const UNIT = 100;
const { ClipType, PolyType, PolyFillType, JoinType, EndType } = Lib;

export const pathOf = (ring: Ring): Path => {
  const out: Path = [];
  for (let i = 0; i + 1 < ring.length; i += 2) {
    out.push({
      X: Math.round((ring[i] as number) * UNIT),
      Y: Math.round((ring[i + 1] as number) * UNIT),
    });
  }
  return out;
};

export const box = (x0: number, y0: number, x1: number, y1: number): Paths => [
  pathOf([x0, y0, x1, y0, x1, y1, x0, y1]),
];

function run(op: number, a: Paths, b: Paths, fill = PolyFillType.pftNonZero): Paths {
  const c = new Lib.Clipper();
  c.AddPaths(a, PolyType.ptSubject, true);
  if (b.length > 0) c.AddPaths(b, PolyType.ptClip, true);
  const out: Paths = [];
  c.Execute(op, out, fill, PolyFillType.pftNonZero);
  return out;
}

export const union = (a: Paths): Paths => run(ClipType.ctUnion, a, []);
export const minus = (a: Paths, b: Paths): Paths => run(ClipType.ctDifference, a, b);
export const both = (a: Paths, b: Paths): Paths => run(ClipType.ctIntersection, a, b);

/** Drawn shapes as one area. Inside a shape a second ring is a hole. */
export const areaOf = (shapes: Shape[]): Paths =>
  union(shapes.flatMap((s) => run(ClipType.ctUnion, s.map(pathOf), [], PolyFillType.pftEvenOdd)));

/** Lines as roads: `half` metres to both sides. */
export function widen(lines: Ring[], half: number): Paths {
  const o = new Lib.ClipperOffset(2);
  o.AddPaths(
    lines.map(pathOf).filter((p) => p.length > 1),
    JoinType.jtMiter,
    EndType.etOpenSquare,
  );
  const out: Paths = [];
  o.Execute(out, half * UNIT);
  return out;
}

/** Takes off everything that is narrower than twice `metres`. The rest keeps its shape. */
export function withoutSlivers(paths: Paths, metres: number): Paths {
  const grow = (from: Paths, by: number): Paths => {
    const o = new Lib.ClipperOffset(2);
    o.AddPaths(from, JoinType.jtMiter, EndType.etClosedPolygon);
    const out: Paths = [];
    o.Execute(out, by * UNIT);
    return out;
  };
  return Lib.Clipper.CleanPolygons(grow(grow(paths, -metres), metres), 0.4 * UNIT);
}

/** Square metres. A hole counts as less than nothing. */
export const sizeOf = (paths: Paths): number =>
  paths.reduce((sum, p) => sum + Lib.Clipper.Area(p), 0) / (UNIT * UNIT);

/** The loose parts of an area, each with its own holes. */
export function parts(paths: Paths): Paths[] {
  const c = new Lib.Clipper();
  c.StrictlySimple = true;
  c.AddPaths(paths, PolyType.ptSubject, true);
  const tree = new Lib.PolyTree();
  c.Execute(ClipType.ctUnion, tree, PolyFillType.pftNonZero, PolyFillType.pftNonZero);
  const out: Paths[] = [];
  const todo = [...tree.Childs()];
  while (todo.length > 0) {
    const node = todo.pop();
    if (!node) break;
    const holes = node.Childs();
    out.push([node.Contour(), ...holes.map((h) => h.Contour())]);
    // Land inside a hole is a part of its own.
    for (const h of holes) todo.push(...h.Childs());
  }
  return out;
}

/** The same area in shapes without holes: a shape with a hole is cut in two right through it. */
export function solid(paths: Paths): Poly[] {
  const out: Poly[] = [];
  const todo = parts(paths);
  while (todo.length > 0) {
    const [outer, hole, ...more] = todo.pop() as [Path, ...Path[]];
    if (!hole) {
      if (outer.length < 3) continue;
      out.push(
        oriented({
          x: outer.map((p) => p.X / UNIT),
          y: outer.map((p) => p.Y / UNIT),
          tag: outer.map(() => 0),
        }),
      );
      continue;
    }
    const range = (path: Path, k: "X" | "Y"): [number, number] => {
      let [lo, hi] = [Infinity, -Infinity];
      for (const p of path) {
        lo = Math.min(lo, p[k]);
        hi = Math.max(hi, p[k]);
      }
      return [lo, hi];
    };
    const [x0, x1] = range(outer, "X");
    const [y0, y1] = range(outer, "Y");
    const across = x1 - x0 > y1 - y0;
    const [a, b] = range(hole, across ? "X" : "Y");
    const at = Math.round((a + b) / 2);
    const rect = (l: number, t: number, r: number, d: number): Paths => [
      [
        { X: l, Y: t },
        { X: r, Y: t },
        { X: r, Y: d },
        { X: l, Y: d },
      ],
    ];
    const whole = [outer, hole, ...more];
    const halves = across
      ? [rect(x0, y0, at, y1), rect(at, y0, x1, y1)]
      : [rect(x0, y0, x1, at), rect(x0, at, x1, y1)];
    for (const half of halves) todo.push(...parts(both(whole, half)));
  }
  return out;
}

/** Left, top, right and bottom, in metres. */
export function extentOf(paths: Paths): [number, number, number, number] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const path of paths) {
    for (const p of path) {
      x0 = Math.min(x0, p.X / UNIT);
      x1 = Math.max(x1, p.X / UNIT);
      y0 = Math.min(y0, p.Y / UNIT);
      y1 = Math.max(y1, p.Y / UNIT);
    }
  }
  return [x0, y0, x1, y1];
}

/** An area in squares of `size` metres, so no single shape has thousands of corners. */
export function tiles(paths: Paths, size: number): Poly[] {
  if (paths.length === 0) return [];
  const [x0, y0, x1, y1] = extentOf(paths);
  const out: Poly[] = [];
  for (let x = x0; x < x1; x += size) {
    const column = both(paths, box(x, y0, Math.min(x + size, x1), y1));
    for (let y = y0; y < y1; y += size) {
      out.push(...solid(both(column, box(x, y, x + size, Math.min(y + size, y1)))));
    }
  }
  return out;
}

/** Area as rings of x, y pairs in metres. */
export const ringsOf = (paths: Paths): [number, number][][] =>
  paths.map((path) => path.map((p): [number, number] => [p.X / UNIT, p.Y / UNIT]));
