/**
 * Name tags: nudged upward so none covers another tag or a building's label stack. Positions are
 * px on the screen.
 */

/** A tag is about this tall and (for a short name) this wide, px. */
const TAG_H = 22;
const TAG_W = 84;
/** Edges closer than this count as touching, not overlapping (keeps the loop below finite). */
const EPS = 1e-6;

/** A tag's spot: `x` is its centre, `y` its bottom edge. */
interface Spot {
  seat: number;
  x: number;
  y: number;
  visible: boolean;
}

/** Something a tag must stay clear of. */
interface Taken {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const finite = (b: Taken): boolean =>
  Number.isFinite(b.left) &&
  Number.isFinite(b.top) &&
  Number.isFinite(b.right) &&
  Number.isFinite(b.bottom);

/**
 * How far up, px, each seat's tag moves. Seats are placed in order. A tag that would overlap a
 * taken box goes up until it is just clear of it; one that would overlap a tag already placed goes
 * up one tag height at a time. Cheap, and stable: the same input always gives the same lifts, so
 * tags do not flicker between frames.
 */
export function tagLifts(
  labels: readonly Spot[],
  taken: readonly Taken[] = [],
): Map<number, number> {
  const lifts = new Map<number, number>();
  const placed: { x: number; y: number }[] = [];
  const ordered = labels.filter((l) => l.visible).sort((a, b) => a.seat - b.seat);
  for (const l of ordered) {
    let lift = 0;
    for (;;) {
      const bottom = l.y - lift;
      let next = lift;
      for (const b of taken) {
        if (
          finite(b) &&
          l.x + TAG_W / 2 > b.left + EPS &&
          l.x - TAG_W / 2 < b.right - EPS &&
          bottom > b.top + EPS &&
          bottom - TAG_H < b.bottom - EPS
        ) {
          next = Math.max(next, l.y - b.top);
        }
      }
      if (
        next === lift &&
        placed.some((p) => Math.abs(p.x - l.x) < TAG_W && Math.abs(p.y - bottom) < TAG_H)
      ) {
        next = lift + TAG_H;
      }
      if (next === lift) break;
      lift = next;
    }
    placed.push({ x: l.x, y: l.y - lift });
    if (lift > 0) lifts.set(l.seat, lift);
  }
  return lifts;
}
