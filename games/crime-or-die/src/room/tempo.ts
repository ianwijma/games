/**
 * The clock of the city on a player's page. Messages come in unevenly, but the picture has to move evenly.
 * So the page shows the city a bit late: late enough that the next message is nearly always there already.
 */

/** Seconds the picture is behind the owner's device: two messages, and a bit for one that is slow. */
export const LATE = 0.14;
/** Seconds past the last message that things still move on by themselves. After that all stands still. */
export const BEYOND = 0.25;

export class Tempo {
  /** Seconds the city's clock is ahead of the one of this device, as the quickest messages say. */
  private lead = Number.NaN;
  private newest = Number.NEGATIVE_INFINITY;
  private shown = Number.NEGATIVE_INFINITY;

  /** A message from this moment in the city came in. `local` in seconds. */
  heard(moment: number, local: number) {
    const lead = moment - local;
    this.newest = Math.max(this.newest, moment);
    // The quickest one says most. Slower ones only count bit by bit, or every hiccup would be felt.
    if (Number.isNaN(this.lead) || Math.abs(lead - this.lead) > 1) this.lead = lead;
    else this.lead += (lead - this.lead) * (lead > this.lead ? 0.25 : 0.01);
  }

  /** The moment to show now. It never goes back, but for a new start. */
  now(local: number): number {
    if (Number.isNaN(this.lead)) return Number.NaN;
    const goal = Math.min(local + this.lead - LATE, this.newest + BEYOND);
    if (goal > this.shown || goal < this.shown - 1) this.shown = goal;
    return this.shown;
  }
  clear() {
    this.lead = Number.NaN;
    this.newest = Number.NEGATIVE_INFINITY;
    this.shown = Number.NEGATIVE_INFINITY;
  }
}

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
