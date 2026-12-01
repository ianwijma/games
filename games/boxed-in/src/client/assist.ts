/**
 * Light aim assist for the touch aim stick (plan C4). It nudges the aim toward the nearest enemy
 * that is within a small angle of it AND that the viewer can see. An enemy the field of view hides
 * is never used, so assist cannot point at someone you do not see.
 */
import { angleDiff, type Viewer } from "./fov";

/** Widest angle (radians, about 8 degrees) between your aim and an enemy that still pulls. */
export const ASSIST_ANGLE = 0.14;
/** How much of the gap is closed (0..1). */
export const ASSIST_PULL = 0.6;

export interface Target {
  x: number;
  y: number;
  alive: boolean;
  self?: boolean;
}

/** The assisted aim. Returns `aim` unchanged when nothing is close enough or visible. */
export function assistAim(
  aim: number,
  from: { x: number; y: number },
  targets: Iterable<Target>,
  viewer: Pick<Viewer, "canSeeXY"> | null,
): number {
  if (!viewer) return aim;
  let bestDist = Number.POSITIVE_INFINITY;
  let bestDiff = 0;
  for (const t of targets) {
    if (t.self || !t.alive) continue;
    if (!viewer.canSeeXY(t.x, t.y, 0.5)) continue;
    const dx = t.x - from.x;
    const dy = t.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.01) continue;
    const diff = angleDiff(Math.atan2(dy, dx), aim);
    if (Math.abs(diff) > ASSIST_ANGLE) continue;
    if (dist < bestDist) {
      bestDist = dist;
      bestDiff = diff;
    }
  }
  return bestDist === Number.POSITIVE_INFINITY ? aim : aim + bestDiff * ASSIST_PULL;
}
