/**
 * A boat that nobody steers goes with the wind (rows 479 and 481): slowly, a bit to one side of straight downwind, and with its side to
 * the wind. Tied up it stays where it is. At anchor it swings on its rope. The numbers come from
 * docs/crime-or-die/research/55-wind-that-turns.md. Always the same steps, no screen and no dice.
 */
import type { Wind } from "./boat";
import { type Car, turnTo } from "./car";

const { abs, atan2, cos, exp, hypot, max, min, sign, sin } = Math;
const DEGREE = Math.PI / 180;

/** Which part of the speed of the wind each goes, and how many degrees to one side of it. */
const DRIFTS: Readonly<Record<string, readonly [part: number, off: number]>> = {
  ...{ bobber: [0.03, 15], "jet-lag": [0.03, 15], splashback: [0.065, 20] },
  ...{ "patrol-boat": [0.065, 20], aquaholic: [0.055, 20], "tunnel-vision": [0.05, 20] },
  ...{ "sea-ya": [0.05, 20], "shallow-grave": [0.05, 20], "knot-guilty": [0.045, 40] },
  ...{ ferrywell: [0.04, 20], "reel-deal": [0.025, 45], pushover: [0.02, 20] },
  godmother: [0.03, 20],
  ...{ "dead-weight": [0.02, 10], "liquid-asset": [0.045, 20], "tax-haven": [0.03, 15] },
};
const PLAIN = [0.04, 20] as const;

/** Where a boat is held, and how many metres of rope it has. None: it is tied up. */
export interface Moor {
  x: number;
  y: number;
  rope: number;
}
/** Metres that a boat at anchor can drift (row 479). */
export const ROPE = 25;

/** A boat, with what makes it another one than the next of its kind. */
type Adrift = Car & { dice: number };
/** Metres per second that this one drifts in this wind. `dice` says to which side. */
export function driftOf({ vehicle, dice }: Pick<Adrift, "vehicle" | "dice">, wind: Wind): Wind {
  const [part, off] = DRIFTS[vehicle.name] ?? PLAIN;
  const by = off * DEGREE * (dice < 0.5 ? 1 : -1);
  const [c, s] = [cos(by) * part, sin(by) * part];
  return [wind[0] * c - wind[1] * s, wind[0] * s + wind[1] * c];
}

/** How soon it goes with the wind, and how soon it turns, by its length. */
const [TAKES, TURNS] = [0.28, 0.05] as const;

/** One step of `dt` seconds. */
export function drifts(b: Adrift, wind: Wind, dt: number, moor: Moor | null = null) {
  if (moor?.rope === 0) {
    [b.vx, b.vy, b.spin] = [0, 0, 0];
    return;
  }
  const heavy = min(1, 9 / b.long);
  const goal = driftOf(b, wind);
  const soon = 1 - exp(-dt * TAKES * heavy);
  b.vx += (goal[0] - b.vx) * soon;
  b.vy += (goal[1] - b.vy) * soon;
  const blows = hypot(wind[0], wind[1]);
  // Its closest side to the wind. That takes about a minute.
  let way = atan2(wind[1], wind[0]) + Math.PI / 2;
  if (abs(turnTo(b.dir, way)) > Math.PI / 2) way += Math.PI;
  if (moor) {
    const [ex, ey] = [moor.x - b.x, moor.y - b.y];
    const far = hypot(ex, ey);
    // The bow comes round to the anchor as the rope gets tight.
    if (far > moor.rope * 0.6) way = atan2(ey, ex);
    if (far > moor.rope) {
      const [nx, ny] = [ex / far, ey / far];
      const away = -(b.vx * nx + b.vy * ny);
      if (away > 0) [b.vx, b.vy] = [b.vx + nx * away, b.vy + ny * away];
      const back = min(far - moor.rope, dt * 0.6);
      [b.x, b.y] = [b.x + nx * back, b.y + ny * back];
    }
  }
  const off = turnTo(b.dir, way);
  const spin = sign(off) * min(abs(off) * 0.12, TURNS * heavy * min(1, blows / 3 + 0.2));
  b.spin += (spin - b.spin) * soon;
  b.dir += b.spin * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  Object.assign(b, { steer: 0, braking: false, marks: false, slide: 0 });
}
/** Faster than this, in metres per second, it still glides on, and the water stops it first. */
export const GLIDES = 0.7;
/** The part of the wind that a boat still feels behind houses and in a harbour. */
export const LEE = 0.4;
export const isGliding = (b: Pick<Car, "vx" | "vy" | "spin">): boolean =>
  max(hypot(b.vx, b.vy) / GLIDES, abs(b.spin) / 0.25) > 1;
