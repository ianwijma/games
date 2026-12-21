/** Name tags of players who stand together: nudged apart upward so none covers another. */

/** A tag is about this tall and (for a short name) this wide, px. */
const TAG_H = 22;
const TAG_W = 84;

interface Spot {
  seat: number;
  x: number;
  y: number;
  visible: boolean;
}

/**
 * How far up, px, each seat's tag moves. Seats are placed in order; a tag that would overlap one
 * already placed goes up one tag height at a time until it is clear. Cheap, and stable: the same
 * positions always give the same lifts, so tags do not flicker between frames.
 */
export function tagLifts(labels: readonly Spot[]): Map<number, number> {
  const lifts = new Map<number, number>();
  const placed: { x: number; y: number }[] = [];
  const ordered = labels.filter((l) => l.visible).sort((a, b) => a.seat - b.seat);
  for (const l of ordered) {
    let lift = 0;
    while (
      placed.some((p) => Math.abs(p.x - l.x) < TAG_W && Math.abs(p.y - (l.y - lift)) < TAG_H)
    ) {
      lift += TAG_H;
    }
    placed.push({ x: l.x, y: l.y - lift });
    if (lift > 0) lifts.set(l.seat, lift);
  }
  return lifts;
}
