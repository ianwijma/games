/**
 * The fingers on the map itself (row 345). The first one is a stick: it walks or drives. Two that come down together zoom. A
 * second one that comes later does nothing at all, so whoever misses a button beside it goes on the way they went. No
 * screen: `mappad.tsx` has that.
 */

/** Pixels: nothing happens below the first, and the second is as far as the stick goes. */
export const [DEAD, FULL] = [8, 62] as const;
/** Milliseconds between two fingers that come down together. */
const TOGETHER = 250;

export interface Stick {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export class Pad {
  private readonly points = new Map<number, [number, number]>();
  /** The finger that steers, from where, and how far it is out. */
  stick: Stick | null = null;
  private since = 0;
  /** Pixels between two fingers that zoom, or 0 when nobody does. */
  private far = 0;

  private apart(): number {
    const [p, q] = [...this.points.values()];
    return p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0;
  }
  press(id: number, x: number, y: number, now: number) {
    const { stick, points } = this;
    const out = stick ? Math.hypot(stick.dx, stick.dy) : 0;
    // Somebody steers already.
    if (stick && (out > DEAD || now - this.since > TOGETHER)) return;
    points.set(id, [x, y]);
    this.since = now;
    this.stick = points.size === 1 ? { id, x, y, dx: 0, dy: 0 } : null;
    this.far = this.apart();
  }
  /** Gives how much closer the picture has to come, or 1 when they do not zoom. */
  move(id: number, x: number, y: number): number {
    const { stick, points, far } = this;
    if (!points.has(id)) return 1;
    points.set(id, [x, y]);
    if (stick?.id === id) [stick.dx, stick.dy] = [x - stick.x, y - stick.y];
    if (far <= 0 || points.size < 2) return 1;
    this.far = Math.max(1, this.apart());
    return far / this.far;
  }
  lift(id: number) {
    this.points.delete(id);
    if (this.stick?.id === id) this.stick = null;
    if (this.points.size < 2) this.far = 0;
  }
  /** Something else took all fingers away. */
  clear() {
    this.points.clear();
    [this.stick, this.far] = [null, 0];
  }
}
