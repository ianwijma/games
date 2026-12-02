/**
 * Field of view (plan C2): what one viewer can see. A cone in the aim direction plus a near circle
 * around the token, both blocked by walls. The Longshot makes the cone narrower and longer.
 *
 * Everything that hides or shows something calls `createViewer`: the fog drawing, the minimap,
 * name labels, aim assist and the spectate camera. An enemy this viewer cannot see must appear
 * nowhere. Bots use the same check (`seesToken`, `seesPoint`), so they see what a person sees.
 * Pure: no drawing, no DOM, no dependency on the rules except the map type.
 */
import type { MapData } from "./map";

export interface ViewPoint {
  x: number;
  y: number;
}

/** View sizes in token widths and radians. */
export const FOV = {
  /** Radius of the circle around the token that is always seen (unless a wall is in the way). */
  near: 3.2,
  /** Cone length and half angle. */
  range: 16,
  half: 0.62,
  /** The Longshot: longer and narrower. */
  longshotRange: 30,
  longshotHalf: 0.3,
  /** "Full view": at least this close counts as seen; the real bound is the screen's (see `createViewer`). */
  fullRange: 24,
} as const;

/** Gun kind code of the Longshot (index into the rules' gun table). */
const LONGSHOT_KIND = 4;
const EPS = 1e-9;
const TURN = Math.PI * 2;
/** Even ray spacing for the round parts of the polygon. */
const ARC_STEPS = 72;

/** The active weapon: a kind code (0..4 guns), a gun id, or nothing. */
export type ViewerWeapon = number | string | null | undefined;

export function isLongshot(weapon: ViewerWeapon): boolean {
  return weapon === LONGSHOT_KIND || weapon === "longshot";
}

export interface Viewer {
  readonly pos: ViewPoint;
  readonly aim: number;
  readonly near: number;
  readonly range: number;
  readonly half: number;
  /** Full view: everything is seen and nothing is fogged. */
  readonly full: boolean;
  /** True when `point`, or any part of a circle of `radius` around it, is seen. */
  canSee(point: ViewPoint, radius?: number): boolean;
  /** Same without allocating a point. */
  canSeeXY(x: number, y: number, radius?: number): boolean;
  /**
   * The visibility polygon, counter-clockwise by angle, for drawing the fog: everything inside it
   * is seen. Computed once per viewer (so once per frame).
   */
  readonly polygon: ViewPoint[];
}

/** Smallest signed difference a - b, in -PI..PI. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % TURN;
  if (d > Math.PI) d -= TURN;
  else if (d < -Math.PI) d += TURN;
  return d;
}

/**
 * Distance from (ox, oy) along the unit direction (dx, dy) to the first wall, or `max` when the way
 * is clear. For bullets: where a shot ends.
 */
export function castRay(
  walls: readonly { x: number; y: number; w: number; h: number }[],
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  max: number,
): number {
  let best = max;
  for (const w of walls) {
    let t0 = 0;
    let t1 = best;
    let hit = true;
    for (let axis = 0; axis < 2 && hit; axis++) {
      const o = axis === 0 ? ox : oy;
      const d = axis === 0 ? dx : dy;
      const lo = axis === 0 ? w.x : w.y;
      const hi = lo + (axis === 0 ? w.w : w.h);
      if (Math.abs(d) < EPS) {
        if (o <= lo + EPS || o >= hi - EPS) hit = false;
      } else {
        let ta = (lo - o) / d;
        let tb = (hi - o) / d;
        if (ta > tb) {
          const s = ta;
          ta = tb;
          tb = s;
        }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 >= t1) hit = false;
      }
    }
    if (hit) best = t0;
  }
  return best;
}

export function createViewer(
  map: Pick<MapData, "walls">,
  pos: ViewPoint,
  aim: number,
  weapon?: ViewerWeapon,
  /** The "Full view" room setting: nothing is hidden, so there is no fog. */
  full = false,
  /**
   * Full view: how far the screen reaches left/right and up/down of the viewer (world units).
   * Without it, everything within `FOV.fullRange` counts.
   */
  screen?: { hw: number; hh: number },
): Viewer {
  const longshot = isLongshot(weapon);
  const range = longshot ? FOV.longshotRange : FOV.range;
  const half = longshot ? FOV.longshotHalf : FOV.half;
  const near = FOV.near;
  const px = pos.x;
  const py = pos.y;

  // Walls that can matter at all: flat [x0, y0, x1, y1, ...] of those within view range.
  const walls: number[] = [];
  for (const w of map.walls) {
    const dx = Math.max(w.x - px, 0, px - (w.x + w.w));
    const dy = Math.max(w.y - py, 0, py - (w.y + w.h));
    if (dx * dx + dy * dy <= range * range) walls.push(w.x, w.y, w.x + w.w, w.y + w.h);
  }

  /** Does the segment a-b pass through the inside of a wall? Touching a face does not count. */
  function blocked(ax: number, ay: number, bx: number, by: number): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    for (let i = 0; i < walls.length; i += 4) {
      let t0 = 0;
      let t1 = 1;
      let hit = true;
      for (let axis = 0; axis < 2 && hit; axis++) {
        const o = axis === 0 ? ax : ay;
        const d = axis === 0 ? dx : dy;
        const lo = walls[i + axis] as number;
        const hi = walls[i + 2 + axis] as number;
        if (Math.abs(d) < EPS) {
          if (o <= lo + EPS || o >= hi - EPS) hit = false;
        } else {
          let ta = (lo - o) / d;
          let tb = (hi - o) / d;
          if (ta > tb) {
            const s = ta;
            ta = tb;
            tb = s;
          }
          if (ta > t0) t0 = ta;
          if (tb < t1) t1 = tb;
          if (t0 >= t1 - EPS) hit = false;
        }
      }
      if (hit) return true;
    }
    return false;
  }

  /** Distance along the unit direction (dx, dy) to the nearest wall, or `max`. */
  function rayDistance(dx: number, dy: number, max: number): number {
    let best = max;
    for (let i = 0; i < walls.length; i += 4) {
      let t0 = 0;
      let t1 = best;
      let hit = true;
      for (let axis = 0; axis < 2 && hit; axis++) {
        const o = axis === 0 ? px : py;
        const d = axis === 0 ? dx : dy;
        const lo = walls[i + axis] as number;
        const hi = walls[i + 2 + axis] as number;
        if (Math.abs(d) < EPS) {
          if (o <= lo + EPS || o >= hi - EPS) hit = false;
        } else {
          let ta = (lo - o) / d;
          let tb = (hi - o) / d;
          if (ta > tb) {
            const s = ta;
            ta = tb;
            tb = s;
          }
          if (ta > t0) t0 = ta;
          if (tb < t1) t1 = tb;
          if (t0 >= t1) hit = false;
        }
      }
      if (hit) best = t0;
    }
    return best;
  }

  /** In the near circle or the cone, ignoring walls. */
  function inShape(x: number, y: number): boolean {
    const dx = x - px;
    const dy = y - py;
    const d = Math.hypot(dx, dy);
    if (d <= near + EPS) return true;
    if (d > range + EPS) return false;
    return Math.abs(angleDiff(Math.atan2(dy, dx), aim)) <= half + EPS;
  }

  function seesPoint(x: number, y: number): boolean {
    return inShape(x, y) && !blocked(px, py, x, y);
  }

  function canSeeXY(x: number, y: number, radius = 0): boolean {
    if (seesPoint(x, y)) return true;
    if (radius <= 0) return false;
    const dx = x - px;
    const dy = y - py;
    const d = Math.hypot(dx, dy);
    if (d < EPS) return true;
    const ux = dx / d;
    const uy = dy / d;
    // The side facing the viewer and the two flanks are the likeliest parts to be seen.
    return (
      seesPoint(x - ux * radius, y - uy * radius) ||
      seesPoint(x - uy * radius, y + ux * radius) ||
      seesPoint(x + uy * radius, y - ux * radius) ||
      seesPoint(x + ux * radius, y + uy * radius)
    );
  }

  /** Full view: exactly what the screen shows, walls or not (so the map shows no one off-screen). */
  function seen(x: number, y: number, radius = 0): boolean {
    if (full && screen) {
      return Math.abs(x - px) <= screen.hw + radius && Math.abs(y - py) <= screen.hh + radius;
    }
    if (full) return Math.hypot(x - px, y - py) <= FOV.fullRange + radius;
    return canSeeXY(x, y, radius);
  }

  let cached: ViewPoint[] | null = null;
  function buildPolygon(): ViewPoint[] {
    const angles: number[] = [];
    for (let k = 0; k < ARC_STEPS; k++) angles.push(-Math.PI + (k * TURN) / ARC_STEPS);
    // Both sides of every discontinuity: the cone edges and the wall corners in range.
    const tiny = 1e-5;
    for (const edge of [aim - half, aim + half]) angles.push(edge - tiny, edge + tiny);
    for (let i = 0; i < walls.length; i += 4) {
      for (let c = 0; c < 4; c++) {
        const cx = walls[i + (c & 1 ? 2 : 0)] as number;
        const cy = walls[i + (c & 2 ? 3 : 1)] as number;
        const a = Math.atan2(cy - py, cx - px);
        angles.push(a - tiny, a + tiny);
      }
    }
    const wrapped = angles.map((a) => angleDiff(a, 0));
    wrapped.sort((a, b) => a - b);
    const out: ViewPoint[] = [];
    for (const a of wrapped) {
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const inCone = Math.abs(angleDiff(a, aim)) <= half + EPS;
      const reach = inCone ? range : near;
      const t = rayDistance(dx, dy, reach);
      out.push({ x: px + dx * t, y: py + dy * t });
    }
    return out;
  }

  return {
    pos: { x: px, y: py },
    aim,
    near,
    range,
    half,
    full,
    canSee: (point, radius = 0) => seen(point.x, point.y, radius),
    canSeeXY: seen,
    get polygon() {
      if (full) return [];
      if (!cached) cached = buildPolygon();
      return cached;
    },
  };
}

// -- one check for bots -------------------------------------------------------

/** Radius the client tests a token with (`scene.ts`). */
export const TOKEN_SEE_RADIUS = 0.5;
/** Radius the client tests a ground point (a bullet, a card) with. */
export const POINT_SEE_RADIUS = 0.2;

/** Where a person stands and looks. */
export interface ViewerPose {
  x: number;
  y: number;
  aim: number;
}

/**
 * The viewer a person at `me` would have. Build one per bot per think and test many targets with
 * `viewerSeesToken` / `viewerSeesPoint`: creating it filters the walls, which costs something.
 */
export function viewerFor(
  map: Pick<MapData, "walls">,
  me: ViewerPose,
  weapon: ViewerWeapon,
  vision: "cone" | "full",
): Viewer {
  return createViewer(map, { x: me.x, y: me.y }, me.aim, weapon, vision === "full");
}

/** Whether `viewer` sees a token at (x, y): the same call the client's scene makes. */
export function viewerSeesToken(viewer: Viewer, x: number, y: number): boolean {
  return viewer.canSeeXY(x, y, TOKEN_SEE_RADIUS);
}

/** Whether `viewer` sees a point such as a card or a bullet. */
export function viewerSeesPoint(
  viewer: Viewer,
  x: number,
  y: number,
  radius: number = POINT_SEE_RADIUS,
): boolean {
  return viewer.canSeeXY(x, y, radius);
}

/** Whether a person standing at `me` (aim, active gun kind) would see a token at (x, y). */
export function seesToken(
  map: Pick<MapData, "walls">,
  me: ViewerPose,
  weapon: ViewerWeapon,
  vision: "cone" | "full",
  x: number,
  y: number,
): boolean {
  return viewerSeesToken(viewerFor(map, me, weapon, vision), x, y);
}

/** Same for a point (a card on the ground, a bullet). */
export function seesPoint(
  map: Pick<MapData, "walls">,
  me: ViewerPose,
  weapon: ViewerWeapon,
  vision: "cone" | "full",
  x: number,
  y: number,
  radius: number = POINT_SEE_RADIUS,
): boolean {
  return viewerSeesPoint(viewerFor(map, me, weapon, vision), x, y, radius);
}
