/** How a chip moves: through the air on a stack, and over the cloth with the stack it is in. Pure. */
import {
  abs,
  clamp,
  cos,
  exp,
  glide,
  type Hit,
  hypot,
  lie,
  type Move,
  mix,
  PI,
  type Spot,
  sin,
  smooth,
} from "./move";

/** As real ones: 39 mm wide and 3.3 mm thick. */
export const CHIP = { radius: 1.95, thick: 0.33 } as const;

/** How long a chip wobbles until it lies flat, and how often it taps while it does. */
const [WOBBLES, BEAT] = [0.19, 0.056] as const;
const TAPS = [1, 2, 3] as const;

export interface Toss {
  from: Spot;
  to: Spot;
  /** Its place in the row that comes now: every next one sounds a bit higher. */
  row?: number;
  /** There is a chip under it. Default: when it does not lie on the table itself. */
  onChip?: boolean;
  seconds?: number;
}

export const tossTime = (from: Spot, to: Spot): number =>
  0.17 + hypot(to.x - from.x, to.z - from.z) * 0.0042;

/** Half a tone higher for each, up to an octave: a win goes up, and it never gets shrill. */
export const higher = (row: number): number => 2 ** (Math.min(row, 12) / 12);

/** Through the air and on the stack. It lands a bit askew and wobbles until it lies flat. */
export function tossChip({ from, to, row = 0, ...how }: Toss): Move {
  const seconds = how.seconds ?? tossTime(from, to);
  const far = hypot(to.x - from.x, to.z - from.z);
  const [start, end] = [lie(from), lie(to)];
  const what = (how.onChip ?? end.y > 0.01) ? "chip" : "felt";
  const pitch = higher(row);
  const high = 2.2 + far * 0.13;
  const askew = 0.16 + 0.05 * sin(row * 2.4);
  const hits: Hit[] = [{ what, after: seconds, loud: 0.75, pitch }];
  for (const n of TAPS) {
    // Every time that it lies flat for a moment.
    const after = seconds + (n - 0.5) * BEAT;
    hits.push({ what, after, loud: 0.3 * 0.5 ** n, pitch: pitch * 1.06 });
  }
  return {
    ...{ lasts: seconds + WOBBLES, there: seconds, ends: to, hits },
    at(s) {
      const t = clamp(s / seconds);
      const after = s - seconds;
      const lean =
        after < 0
          ? askew * smooth(t * 3)
          : askew * exp(-after / 0.05) * abs(cos((PI * after) / BEAT)) * (after < WOBBLES ? 1 : 0);
      return {
        // In the air nothing slows it down. It falls on the stack, and does not float to it.
        ...{ x: mix(start.x, end.x, t), z: mix(start.z, end.z, t) },
        y: mix(start.y, end.y, t) + 4 * high * t * (1 - t) + CHIP.radius * end.size * sin(lean),
        ...{ turn: mix(start.turn, end.turn, t), roll: 0, size: mix(start.size, end.size, t) },
        ...{ lean, leans: row * 1.9 + s * 21, bend: 0, peel: 0 },
      };
    },
  };
}

/**
 * Pushed over the cloth with the stack that it is in. `level`: how many are under it. The higher ones
 * come a moment later and catch up, so a stack bends when it goes and when it stops.
 */
export function pushChip(from: Spot, to: Spot, level = 0, seconds = 0.36): Move {
  const [start, end] = [lie(from), lie(to)];
  const late = Math.min(level, 14) * 0.0035;
  const hits: Hit[] =
    level === 0
      ? [
          { what: "slide", after: 0, loud: 0.45 },
          { what: "chip", after: seconds, loud: 0.3 },
        ]
      : [];
  return {
    ...{ lasts: seconds + late, there: seconds, ends: to, hits },
    at(s) {
      const way = glide((s - late) / seconds, 0.32);
      return {
        ...end,
        ...{ x: mix(start.x, end.x, way), z: mix(start.z, end.z, way) },
        ...{ y: mix(start.y, end.y, way), size: mix(start.size, end.size, way) },
        turn: mix(start.turn, end.turn, way),
      };
    },
  };
}

/** What chips are worth, the biggest first, at a table that has nothing else in mind. */
export const VALUES: readonly number[] = [500, 100, 25, 5, 1];

/**
 * The chips for this amount, the biggest at the bottom. With more than `most` it takes the biggest ones.
 * `values`: which chips there are at this table, the biggest first.
 */
export function chipsFor(amount: number, most = 12, values = VALUES): number[] {
  const out: number[] = [];
  let left = Math.floor(amount);
  for (const value of values) {
    while (left >= value && out.length < most) {
      out.push(value);
      left -= value;
    }
  }
  return out;
}
