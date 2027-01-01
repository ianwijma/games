/** Where something is between two messages that tell of it. In here, because the page of a feature takes values from `play` and not from `room`. */

/** Something that was somewhere at a moment. */
export interface Sample {
  t: number;
}
/**
 * What came in about one thing, to know where it is in between. Gives the two around a moment and how far
 * it is from the first to the second. Past the last one, that is more than 1.
 */
export class Track<S extends Sample> {
  private readonly list: S[] = [];
  add(s: S) {
    const { list } = this;
    if (list.length > 0 && s.t <= (list[list.length - 1] as S).t) return;
    list.push(s);
    if (list.length > 6) list.shift();
  }
  get last(): S | null {
    return this.list[this.list.length - 1] ?? null;
  }
  at(t: number): { a: S; b: S; part: number } | null {
    const { list } = this;
    const last = list[list.length - 1];
    if (!last) return null;
    if (list.length === 1 || t <= (list[0] as S).t) {
      const only = t <= (list[0] as S).t ? (list[0] as S) : last;
      return { a: only, b: only, part: 0 };
    }
    let i = list.length - 2;
    while (i > 0 && (list[i] as S).t > t) i--;
    const [a, b] = [list[i] as S, list[i + 1] as S];
    return { a, b, part: (t - a.t) / (b.t - a.t) };
  }
}

/** Between two numbers. */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Between two directions, the short way round. */
export const mixTurn = (a: number, b: number, t: number): number => {
  const turn = ((b - a) / (Math.PI * 2)) % 1;
  return a + (turn > 0.5 ? turn - 1 : turn < -0.5 ? turn + 1 : turn) * Math.PI * 2 * t;
};
/**
 * Between two spots of something with a speed at both: a smooth curve, not a corner at every message. `long`
 * is how many seconds lie between them.
 */
export function curve(
  a: number,
  va: number,
  b: number,
  vb: number,
  t: number,
  long: number,
): number {
  // Past the last message it goes straight on.
  if (t > 1) return b + vb * (t - 1) * long;
  const [t2, t3] = [t * t, t * t * t];
  return (
    a * (2 * t3 - 3 * t2 + 1) +
    va * long * (t3 - 2 * t2 + t) +
    b * (3 * t2 - 2 * t3) +
    vb * long * (t3 - t2)
  );
}
