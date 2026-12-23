/**
 * Nobody stays stuck (saves carry positions, and a ghost's may be inside a wall): the one rule for a
 * world that is loaded, a `rejoin` and a let-in. Pure and deterministic.
 */
import { boxFree, nearestFree } from "./move";
import type { WorldView } from "./world";

/**
 * A character whose box is not free steps to the nearest free tile that is no closed pocket, and
 * stops working. A ghost stays, and so does anyone who stands well.
 */
export function unstick(
  world: WorldView,
  body: { x: number; y: number; ghost?: boolean; job?: unknown },
): void {
  if (body.ghost || boxFree(world, body.x, body.y)) return;
  const at = nearestFree(world, body.x, body.y);
  if (!at) return;
  body.x = at.x;
  body.y = at.y;
  if (body.job) body.job = null;
}
