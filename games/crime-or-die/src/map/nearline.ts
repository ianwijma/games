/** A line of points, such as a river or a railway, for who asks over and over which point of it is close by. */
export class NearLine {
  /** The box round it. */
  private readonly x0: number;
  private readonly y0: number;
  private readonly x1: number;
  private readonly y1: number;
  /** The most metres between two points that follow each other. */
  private readonly step: number;
  /** Only the points `from` up to `to`. */
  constructor(
    private readonly x: readonly number[],
    private readonly y: readonly number[],
    private readonly from: number,
    private readonly to: number,
  ) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    let most = 0;
    for (let i = from; i < to; i++) {
      const px = x[i] as number;
      const py = y[i] as number;
      x0 = Math.min(x0, px);
      y0 = Math.min(y0, py);
      x1 = Math.max(x1, px);
      y1 = Math.max(y1, py);
      if (i === from) continue;
      const ex = px - (x[i - 1] as number);
      const ey = py - (y[i - 1] as number);
      most = Math.max(most, ex * ex + ey * ey);
    }
    [this.x0, this.y0, this.x1, this.y1] = [x0, y0, x1, y1];
    // A hair more, here and below, so what is rounded off never skips a point that counts.
    this.step = Math.sqrt(most) * 1.000001 || 1;
  }

  /**
   * The first of its points that lies closest to a spot. -1: none of them lies within `room` metres. From a point far away it takes no
   * smaller steps than it has to: those that it skips cannot be within `room`.
   */
  closest(px: number, py: number, room: number): number {
    const out = room * 1.000001;
    if (px < this.x0 - out || px > this.x1 + out) return -1;
    if (py < this.y0 - out || py > this.y1 + out) return -1;
    const { x, y, to, step } = this;
    let best = Infinity;
    let at = -1;
    for (let i = this.from; i < to; ) {
      const dx = (x[i] as number) - px;
      const dy = (y[i] as number) - py;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        at = i;
      }
      const spare = Math.sqrt(d) - out;
      i += spare > step ? Math.floor(spare / step) : 1;
    }
    return best > room * room ? -1 : at;
  }
}
