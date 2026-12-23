/** A line to drive along: any spot on it by its distance from the start. */

/** Where `Line.locate` puts its answer, so a frame with a thousand cars makes no rubbish. */
export interface Dot {
  x: number;
  y: number;
}

export class Line {
  readonly long: number;
  /** `at`: the distance of every point, for a line that is measured in another way than straight on. */
  constructor(
    readonly x: number[],
    readonly y: number[],
    readonly at: number[] = distances(x, y),
    /** Metres above the street per point. Without it the whole line lies on the street. */
    readonly high: number[] | null = null,
  ) {
    this.long = at[at.length - 1] ?? 0;
  }

  /** How many metres above the street it lies at a distance. */
  highAt(s: number): number {
    const { high, at } = this;
    if (!high) return 0;
    let [lo, hi] = [0, at.length - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((at[mid] as number) <= s) lo = mid;
      else hi = mid - 1;
    }
    const [a, b] = [at[lo] as number, at[lo + 1] as number];
    const t = Math.min(1, Math.max(0, (s - a) / (b - a || 1)));
    const h = high[lo] as number;
    return h + ((high[lo + 1] ?? h) - h) * t;
  }

  /** Before the start and past the end it goes straight on. */
  locate(s: number, out: Dot): Dot {
    const { x, y, at } = this;
    let [lo, hi] = [0, at.length - 2];
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((at[mid] as number) <= s) lo = mid;
      else hi = mid - 1;
    }
    const [a, b] = [at[lo] as number, at[lo + 1] as number];
    const t = (s - a) / (b - a || 1);
    const [px, py] = [x[lo] as number, y[lo] as number];
    out.x = px + ((x[lo + 1] ?? px) - px) * t;
    out.y = py + ((y[lo + 1] ?? py) - py) * t;
    return out;
  }

  /** Which way it runs at a distance, as a direction. */
  way(s: number): [number, number] {
    const [p, q] = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    this.locate(Math.max(0, s - 0.5), p);
    this.locate(Math.min(this.long, s + 0.5), q);
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return [(q.x - p.x) / len, (q.y - p.y) / len];
  }

  /** The closest spot on it: how far along, and how far away. */
  nearest(px: number, py: number): { s: number; off: number } {
    let best = { s: 0, off: Infinity };
    for (let i = 0; i + 1 < this.x.length; i++) {
      const [ax, ay] = [this.x[i] as number, this.y[i] as number];
      const [ex, ey] = [(this.x[i + 1] as number) - ax, (this.y[i + 1] as number) - ay];
      const long = ex * ex + ey * ey || 1;
      const t = Math.min(1, Math.max(0, ((px - ax) * ex + (py - ay) * ey) / long));
      const off = Math.hypot(ax + ex * t - px, ay + ey * t - py);
      if (off >= best.off) continue;
      const [a, b] = [this.at[i] as number, this.at[i + 1] as number];
      best = { s: a + (b - a) * t, off };
    }
    return best;
  }
}

function distances(x: number[], y: number[]): number[] {
  let run = 0;
  return x.map((v, i) => {
    if (i > 0) run += Math.hypot(v - (x[i - 1] as number), (y[i] as number) - (y[i - 1] as number));
    return run;
  });
}

/** The same points without sharp corners: each becomes a bend that starts `room` metres before it. */
export function rounded(x: number[], y: number[], room: number): Line {
  const [ox, oy]: [number[], number[]] = [[x[0] as number], [y[0] as number]];
  for (let i = 1; i + 1 < x.length; i++) {
    const [px, py] = [x[i] as number, y[i] as number];
    const [ax, ay] = [px - (x[i - 1] as number), py - (y[i - 1] as number)];
    const [bx, by] = [(x[i + 1] as number) - px, (y[i + 1] as number) - py];
    const [a, b] = [Math.hypot(ax, ay) || 1, Math.hypot(bx, by) || 1];
    // Hardly a bend at all.
    if ((ax * bx + ay * by) / (a * b) > 0.9995) {
      ox.push(px);
      oy.push(py);
      continue;
    }
    const t = Math.min(room, a * 0.45, b * 0.45);
    const [sx, sy] = [px - (ax / a) * t, py - (ay / a) * t];
    const [ex, ey] = [px + (bx / b) * t, py + (by / b) * t];
    for (let k = 0; k <= 4; k++) bezier(ox, oy, k / 4, sx, sy, px, py, ex, ey);
  }
  ox.push(x[x.length - 1] as number);
  oy.push(y[y.length - 1] as number);
  return new Line(ox, oy);
}

/** One point of a bend from `a` to `b` that is pulled towards `m`. */
export function bezier(
  x: number[],
  y: number[],
  t: number,
  ax: number,
  ay: number,
  mx: number,
  my: number,
  bx: number,
  by: number,
) {
  const [p, q, r] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
  x.push(ax * p + mx * q + bx * r);
  y.push(ay * p + my * q + by * r);
}
