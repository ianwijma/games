/**
 * The hands at the wheel of somebody who does not play: where to steer to get to a spot, when to brake, what to go round,
 * and how to back out of a corner. The car drives with the same physics as that of a player. No screen and no dice.
 */
import { type Car, forwards, HANDS_OFF, type Steering, speedOf, turnTo } from "../drive/car";
import type { Line } from "../traffic/line";

/** What they remember between two looks. */
export interface Hands {
  /** Seconds they want to go on and do not, and seconds they still back away. */
  stuck: number;
  back: number;
  /** Which way they steer while they do that. */
  side: number;
}
export const noHands = (): Hands => ({ stuck: 0, back: 0, side: 1 });

/** Which other ways they look at, in radians beside the one they want. */
const BESIDE = [0, 0.22, -0.22, 0.45, -0.45, 0.8, -0.8] as const;
/** Metres between two looks along such a way. */
const EVERY = 1.8;
/** Metres per second they lose in a second when they brake, on purpose less than the car can. */
const BRAKES = 7;
/** Seconds against something before they back away, and how long they do. */
const [PATIENCE, BACKS] = [0.9, 1.3];
/** Metres a turn of one radian is worth: rather a bit closer to something than right across the road. */
const TURNS = 9;

/** How fast you can go to stand still after so many metres. */
export const stopsIn = (metres: number): number => Math.sqrt(2 * BRAKES * Math.max(0, metres));

/**
 * What to do with the wheel and the pedals for the next `dt` seconds. `want`: metres per second. `taken`: whether
 * something is in the way at a spot.
 */
export function steer(
  car: Car,
  goal: { x: number; y: number },
  want: number,
  hands: Hands,
  dt: number,
  taken: (x: number, y: number) => boolean,
): Steering {
  const u = forwards(car);
  const v = speedOf(car);
  const toward = Math.atan2(goal.y - car.y, goal.x - car.x);
  if (hands.back > 0) {
    hands.back -= dt;
    return { ...HANDS_OFF, brake: 1, turn: hands.side };
  }
  if (want < 0.5) {
    hands.stuck = 0;
    return { ...HANDS_OFF, brake: u > 0.7 ? 1 : 0 };
  }
  // How far every way is free, and which one is worth it.
  const reach = Math.min(24, 7 + v * 0.9);
  let [best, free, most] = [toward, 0, Number.NEGATIVE_INFINITY];
  for (const off of BESIDE) {
    const dir = toward + off;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    let far = car.long / 2 + 0.8;
    while (far < reach && !taken(car.x + c * far, car.y + s * far)) far += EVERY;
    const worth = Math.min(far, reach) - Math.abs(off) * TURNS;
    if (worth > most) [best, free, most] = [dir, far, worth];
    // Nothing in the way of the one they want.
    if (off === 0 && far >= reach) break;
  }
  const off = turnTo(car.dir, best);
  // Slowly through a sharp bend, and in time before what stands there.
  const bend = 26 * (1 - Math.min(1, Math.abs(off) / 1.4) * 0.82);
  const stops = Math.max(2, stopsIn(free - car.long / 2 - 1));
  const goes = Math.min(want, bend, free >= reach ? 99 : stops);
  if (v < 0.8) hands.stuck += dt;
  else hands.stuck = Math.max(0, hands.stuck - dt * 2);
  if (hands.stuck > PATIENCE) {
    // Backwards the front goes the other way.
    Object.assign(hands, { stuck: 0, back: BACKS, side: -Math.sign(off) || 1 });
  }
  const turn = Math.max(-1, Math.min(1, off * 2.6));
  if (u > goes + 1) return { ...HANDS_OFF, brake: Math.min(1, (u - goes) / 5), turn };
  return { ...HANDS_OFF, gas: u < goes ? 1 : 0, turn };
}

/** A line to drive along, and how far along it they are. */
export interface Way {
  line: Line;
  s: number;
}
/** Where to look on the way now, and how fast its bends let them go. `done`: they are at the end of it. */
export function along(
  way: Way,
  car: Car,
  fast: number,
): { goal: { x: number; y: number }; want: number; done: boolean } {
  const { line } = way;
  // Only a bit further on, so a way that crosses itself goes round once.
  let [best, least] = [way.s, Number.POSITIVE_INFINITY];
  const spot = { x: 0, y: 0 };
  for (let s = way.s; s <= Math.min(line.long, way.s + 14); s += 1) {
    line.locate(s, spot);
    const far = Math.hypot(spot.x - car.x, spot.y - car.y);
    if (far < least) [best, least] = [s, far];
  }
  way.s = best;
  const v = speedOf(car);
  const goal = { x: 0, y: 0 };
  line.locate(Math.min(line.long, best + 6 + v * 0.45), goal);
  const [ax, ay] = line.way(best + 3);
  let want = fast;
  for (const ahead of [8, 14, 22]) {
    const [bx, by] = line.way(Math.min(line.long, best + ahead));
    const angle = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)));
    if (angle < 0.25) continue;
    // In time for a bend that is still to come.
    const slow = Math.max(6, 15 - angle * 6);
    want = Math.min(want, Math.sqrt(slow * slow + 2 * BRAKES * Math.max(0, ahead - 8)));
  }
  return { goal, want, done: best > line.long - 6 };
}
