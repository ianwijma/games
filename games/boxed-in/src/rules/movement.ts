/**
 * Walking (plan S1): the same code runs on the host, in `predict` and in tests. A token is a circle
 * that slides along wall faces and around corners and stays inside the board outline.
 */
import type { MapData } from "./map";
import { type Controls, DT } from "./types";
import { RULES } from "./weapons";
import { q3, resolveCircle } from "./world";

/** Longest single step; longer moves (knock-back) are cut into pieces so nothing tunnels. */
const MAX_SUBSTEP = 0.25;

/** Moves a circle by `(dx, dy)`, sliding along walls. */
export function moveCircle(
  map: MapData,
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number = RULES.tokenRadius,
): [number, number] {
  const len = Math.hypot(dx, dy);
  if (len === 0) return [x, y];
  const n = Math.max(1, Math.ceil(len / MAX_SUBSTEP));
  let px = x;
  let py = y;
  for (let i = 0; i < n; i++) {
    [px, py] = resolveCircle(map, px + dx / n, py + dy / n, r);
  }
  return [px, py];
}

/** One tick of walking with a move vector (clamped to length 1). */
export function walk(map: MapData, x: number, y: number, mx: number, my: number): [number, number] {
  const len = Math.hypot(mx, my);
  if (len === 0 || !Number.isFinite(len)) return [x, y];
  const k = (RULES.walkSpeed * DT) / Math.max(1, len);
  const [nx, ny] = moveCircle(map, x, y, mx * k, my * k);
  return [q3(nx), q3(ny)];
}

/** `predict` for the board: replay unhandled controls from a known position. */
export function walkAll(
  map: MapData,
  x: number,
  y: number,
  controls: readonly Pick<Controls, "x" | "y">[],
): [number, number] {
  let px = x;
  let py = y;
  for (const c of controls) [px, py] = walk(map, px, py, c.x, c.y);
  return [px, py];
}
