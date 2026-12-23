/**
 * A round that vehicles make for ever: a closed way with round corners, and places where they stop. It
 * speeds up and brakes like something heavy. Where one is follows from the clock alone.
 */

export interface HaulStop {
  /** Where: a part of the way from 0 to 1, or the closest spot of the way to this one. */
  at?: number;
  near?: [number, number];
  /** Seconds it stands there. Null: what is left of the round. Only one stop can have that. */
  wait: number | null;
  /** Whether it carries something from here on. */
  load: boolean;
}
interface Leg {
  /** Seconds into the round at which it gets here, and at which it drives on. */
  from: number;
  until: number;
  /** Metres along the way. */
  s: number;
  load: boolean;
}
export interface Haul {
  id: string;
  seed: number;
  line: (s: number) => [number, number];
  long: number;
  box: [number, number, number, number];
  stops: Leg[];
  /** Seconds of one round, how many go round, and seconds its clock runs behind. */
  round: number;
  many: number;
  phase: number;
  speed: number;
  floor: number;
}

/** Metres per second it gains or loses in a second. */
const PULL = 1.4;

/** Seconds something needs for so many metres, from stand to stand. */
export function travel(far: number, speed: number): number {
  const both = (speed * speed) / PULL;
  return far < both ? 2 * Math.sqrt(far / PULL) : far / speed + speed / PULL;
}
/** How far it is after `t` seconds, and how fast it goes. */
function underway(far: number, speed: number, t: number): [number, number] {
  const all = travel(far, speed);
  if (t <= 0) return [0, 0];
  if (t >= all) return [far, 0];
  const up = Math.min(speed, Math.sqrt(far * PULL)) / PULL;
  if (t < up) return [(PULL * t * t) / 2, PULL * t];
  const left = all - t;
  if (left < up) return [far - (PULL * left * left) / 2, PULL * left];
  return [(PULL * up * up) / 2 + PULL * up * (t - up), PULL * up];
}

/** Puts a round corner of `r` metres at every point of a closed way. */
function rounded(points: readonly [number, number][], r: number): [number, number][] {
  const n = points.length;
  const p = (i: number) => points[((i % n) + n) % n] as [number, number];
  return points.flatMap((q, i): [number, number][] => {
    const toward = (o: [number, number]): [number, number] => {
      const [dx, dy] = [o[0] - q[0], o[1] - q[1]];
      const len = Math.hypot(dx, dy) || 1;
      const far = Math.min(r, len / 2);
      return [q[0] + (dx / len) * far, q[1] + (dy / len) * far];
    };
    const [a, b] = [toward(p(i - 1)), toward(p(i + 1))];
    // Close enough to a piece of a circle.
    return Array.from({ length: 7 }, (_, k) => {
      const t = k / 6;
      const [u, v, w] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      return [u * a[0] + v * q[0] + w * b[0], u * a[1] + v * q[1] + w * b[1]];
    });
  });
}

export function haulOf(
  id: string,
  points: readonly [number, number][],
  corner: number,
  speed: number,
  wanted: readonly HaulStop[],
  many: number,
  seed: number,
  floor = 0,
  /** Seconds of the whole round, when one of the stops takes what is left. */
  round = 0,
): Haul {
  const way = rounded(points, corner);
  way.push(way[0] as [number, number]);
  const at = [0];
  for (let i = 1; i < way.length; i++) {
    const [p, q] = [way[i - 1], way[i]] as [[number, number], [number, number]];
    at.push((at[i - 1] as number) + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const long = at[at.length - 1] as number;
  const line = (s: number): [number, number] => {
    const t = ((s % long) + long) % long;
    let [lo, hi] = [0, at.length - 1];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((at[mid] as number) <= t) lo = mid;
      else hi = mid;
    }
    const [p, q] = [way[lo], way[hi]] as [[number, number], [number, number]];
    const part = (t - (at[lo] as number)) / ((at[hi] as number) - (at[lo] as number) || 1);
    return [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part];
  };
  const closest = ([x, y]: [number, number]) => {
    let [best, least] = [0, Infinity];
    for (let s = 0; s < long; s += 0.25) {
      const [px, py] = line(s);
      const far = Math.hypot(px - x, py - y);
      if (far < least) [best, least] = [s, far];
    }
    return best;
  };
  const places = wanted.map((w) => (w.near ? closest(w.near) : (w.at ?? 0) * long));
  const drive = places.reduce((sum, s, k) => {
    const next = places[(k + 1) % places.length] as number;
    return sum + travel((((next - s) % long) + long) % long || long, speed);
  }, 0);
  const fixed = wanted.reduce((sum, w) => sum + (w.wait ?? 0), 0);
  const rest = Math.max(0, round - drive - fixed);
  let now = 0;
  const stops = wanted.map((w, k): Leg => {
    const s = places[k] as number;
    const from = now;
    const until = from + (w.wait ?? rest);
    const next = places[(k + 1) % places.length] as number;
    now = until + travel((((next - s) % long) + long) % long || long, speed);
    return { from, until, s, load: w.load };
  });
  const [xs, ys] = [way.map((p) => p[0]), way.map((p) => p[1])];
  const box: Haul["box"] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const phase = (Math.abs(seed) % 1000) / 10;
  return { id, seed, line, long, box, stops, round: now, many, phase, speed, floor };
}

/** Where one is `t` seconds after it began: metres along the way, how fast, and in which round. */
export function spotAt(h: Haul, t: number) {
  const turn = Math.floor(t / h.round);
  const now = t - turn * h.round;
  let k = h.stops.length - 1;
  while (k > 0 && (h.stops[k] as Leg).from > now) k--;
  const leg = h.stops[k] as Leg;
  if (now < leg.until) return { s: leg.s, v: 0, load: leg.load, turn };
  const next = h.stops[(k + 1) % h.stops.length] as Leg;
  const far = (((next.s - leg.s) % h.long) + h.long) % h.long || h.long;
  const [s, v] = underway(far, h.speed, now - leg.until);
  return { s: leg.s + s, v, load: leg.load, turn };
}
