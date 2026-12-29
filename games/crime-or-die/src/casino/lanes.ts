/**
 * "No Brakes", the game on the cabinets of an arcade: a road with four lanes, traffic that is always too slow, and a car that only
 * goes faster. It ends with the first bump. All of it runs on the page of who plays; the owner's device throws the seed and
 * looks whether the score can be true. Pure.
 */
import type { Rng } from "../map/index";

export const LANES = 4;
/** Metres of road before the car that can be seen. */
export const AHEAD = 32;
/** Metres per second at the start, and what comes on top of that every second. */
const [START, FASTER] = [15, 0.33] as const;
/** The traffic drives as well, so it comes closer with this part of the speed. */
const CLOSER = 0.6;
/** Metres between two rows of traffic, and what the speed adds to that. */
const [GAP, ROOM] = [11, 0.35] as const;
/** How likely a lane beside the free one is taken: at the start, and after a minute. */
const [EMPTY, FULL] = [0.3, 0.78] as const;
/** Metres in which two of them touch, and how much of a lane. */
const [LONG, WIDE] = [4.3, 0.6] as const;
/** Lanes in a second when they change to another one. */
const SLIDES = 8;
/** What a coin on the road is worth. A metre is a point. */
export const COIN = 25;

export interface Oncoming {
  lane: number;
  /** Metres before the car. Below nothing it is behind. */
  y: number;
  /** A coin, or what it looks like, from 0 to 1. */
  look: number | "coin";
}
export interface Road {
  time: number;
  speed: number;
  /** Metres that it drove. */
  far: number;
  coins: number;
  /** Where it wants to be, and where it is. */
  lane: number;
  x: number;
  traffic: Oncoming[];
  /** Metres until the next row, and the lane that is free in it. */
  next: number;
  free: number;
  over: boolean;
}
export const newRoad = (): Road => ({
  ...{ time: 0, speed: START, far: 0, coins: 0, lane: 1, x: 1 },
  ...{ traffic: [], next: 4, free: 1, over: false },
});
export const scoreOf = ({ far, coins }: Pick<Road, "far" | "coins">): number =>
  Math.floor(far) + coins * COIN;

export function steerRoad(road: Road, by: 1 | -1) {
  road.lane = Math.max(0, Math.min(LANES - 1, road.lane + by));
}
/** `dt` seconds later. */
export function stepRoad(road: Road, rng: Rng, dt: number) {
  if (road.over) return;
  road.time += dt;
  road.speed = START + road.time * FASTER;
  road.far += road.speed * dt;
  const to = road.lane - road.x;
  road.x += Math.max(-SLIDES * dt, Math.min(SLIDES * dt, to));
  const closer = road.speed * CLOSER * dt;
  for (const t of road.traffic) t.y -= closer;
  road.traffic = road.traffic.filter((t) => t.y > -9);
  road.next -= closer;
  if (road.next <= 0) row(road, rng);
  for (const t of [...road.traffic]) {
    if (Math.abs(t.y) > LONG || Math.abs(t.lane - road.x) > WIDE) continue;
    if (t.look !== "coin") {
      road.over = true;
      return;
    }
    road.coins++;
    road.traffic.splice(road.traffic.indexOf(t), 1);
  }
}
/** One lane is always free, and it is never more than one or two away from the free one before it. */
function row(road: Road, rng: Rng) {
  const hard = Math.min(1, road.time / 60);
  const most = rng.next() < hard * 0.4 ? 2 : 1;
  const step = rng.int(2 * most + 1) - most;
  road.free = Math.max(0, Math.min(LANES - 1, road.free + step));
  for (let lane = 0; lane < LANES; lane++) {
    if (lane === road.free) {
      if (rng.next() < 0.5) road.traffic.push({ lane, y: AHEAD + 6, look: "coin" });
      continue;
    }
    if (rng.next() > EMPTY + (FULL - EMPTY) * hard) continue;
    // Not in one straight line, or it looks like a wall.
    road.traffic.push({ lane, y: AHEAD + 6 + rng.next() * 2.4, look: rng.next() });
  }
  road.next += GAP + road.speed * ROOM;
}
/** The most that somebody can have after so many seconds. A bit more, because their clock is not ours. */
export const mostAfter = (seconds: number): number => {
  const t = seconds + 1.5;
  return START * t + (FASTER * t * t) / 2 + COIN * (t / 0.9 + 1);
};
