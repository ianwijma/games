/**
 * A smooth position for your own token, camera and vision cone. The predicted position only changes
 * in whole simulation steps (30 Hz) and is nudged by snapshot reconciliation, so drawing it directly
 * shakes on a 60/120 Hz screen. Each render frame we walk a visual position by the held input (same
 * collision as the rules, so walls still block) and ease it toward the prediction. Drawing only:
 * gameplay keeps the raw predicted position.
 */
import type { MapData } from "../rules/map";
import { moveCircle } from "../rules/movement";
import { RULES } from "../rules/weapons";

/** Time constant (ms) of the pull toward the predicted position. */
const TAU_MS = 80;
/** A gap larger than this (tokens) is a teleport (respawn, landing): snap. */
const SNAP_DIST = 1;

export interface Pos {
  x: number;
  y: number;
}

export interface PoseSmoother {
  /** Advance one render frame. `dtMs` is the frame time, `mx`/`my` the held move input (-1..1). */
  update(dtMs: number, mx: number, my: number, predicted: Pos): Pos;
  reset(): void;
}

export function createPoseSmoother(map: MapData): PoseSmoother {
  let vx = 0;
  let vy = 0;
  let init = false;
  const out: Pos = { x: 0, y: 0 };

  return {
    update(dtMs, mx, my, predicted) {
      if (!init || Math.hypot(predicted.x - vx, predicted.y - vy) > SNAP_DIST) {
        init = true;
        vx = predicted.x;
        vy = predicted.y;
      } else {
        const dt = Math.min(0.1, Math.max(0, dtMs / 1000));
        const len = Math.hypot(mx, my);
        if (len > 0 && Number.isFinite(len)) {
          const k = (RULES.walkSpeed * dt) / Math.max(1, len);
          [vx, vy] = moveCircle(map, vx, vy, mx * k, my * k);
        }
        const e = 1 - Math.exp(-dtMs / TAU_MS);
        vx += (predicted.x - vx) * e;
        vy += (predicted.y - vy) * e;
        if (Math.hypot(predicted.x - vx, predicted.y - vy) > SNAP_DIST) {
          vx = predicted.x;
          vy = predicted.y;
        }
      }
      out.x = vx;
      out.y = vy;
      return out;
    },
    reset() {
      init = false;
    },
  };
}

/**
 * Mouse aim. While the camera follows your token it sits at the screen centre `(cx, cy)`, so aim from
 * there; the world position (which changes in steps) does not matter. Null inside the dead zone.
 */
export function pointerAim(
  px: number,
  py: number,
  cx: number,
  cy: number,
  deadPx = 0,
): number | null {
  const dx = px - cx;
  const dy = py - cy;
  if (Math.hypot(dx, dy) <= deadPx) return null;
  return Math.atan2(dy, dx);
}
