/** How each system drives: how fast, how long a stop is, and how far from a crossing. */
import { clamp } from "../num";
import type { System } from "../types";

/**
 * Metres per second between stops, how much faster it gets in every second, and seconds at a stop. A
 * bus is the slowest: it stands in the traffic. How often one comes is a setting: see `Transit.every`.
 */
export const DRIVE: Record<System, { speed: number; gain: number; wait: number }> = {
  tram: { speed: 11, gain: 1, wait: 9 },
  express: { speed: 18, gain: 1, wait: 12 },
  metro: { speed: 20, gain: 1.1, wait: 12 },
  bus: { speed: 9, gain: 1, wait: 8 },
  // Faster than a real one there: nobody likes to wait.
  train: { speed: 38, gain: 2, wait: 14 },
};
/** What runs over the roads. The metro and the railway have a way of their own. */
export type OnRoad = Exclude<System, "metro" | "train">;

/** How fast it gets on a ride of this length, and how many seconds it takes to get there. */
function topOf(system: System, metres: number): [speed: number, ramp: number] {
  const { speed, gain } = DRIVE[system];
  // Between two stops close to each other it has to brake before it is at full speed.
  const top = Math.min(speed, Math.sqrt(Math.max(0, metres) * gain));
  return [top, top / gain];
}

/** Seconds from standing still at one stop to standing still at the next. */
export function rideTime(system: System, metres: number): number {
  const [top, ramp] = topOf(system, metres);
  return top > 0 ? metres / top + ramp : 0;
}

/**
 * How far it is after so many seconds. Heavy things start slowly, get up to speed, and brake just as
 * gently before the next stop.
 */
export function rideAt(system: System, metres: number, seconds: number): number {
  const [top, ramp] = topOf(system, metres);
  if (top <= 0) return 0;
  const all = metres / top + ramp;
  const t = clamp(seconds, 0, all);
  /** Metres in the first seconds, when the speed goes up like an S. */
  const start = (s: number) => {
    const u = s / ramp;
    return top * ramp * (u * u * u - (u * u * u * u) / 2);
  };
  if (t < ramp) return start(t);
  if (t > all - ramp) return metres - start(all - t);
  return start(ramp) + top * (t - ramp);
}
/** How long a stop is, in metres. */
export const STOP_LONG: Record<System, number> = {
  ...{ tram: 36, express: 84, metro: 110, bus: 14 },
  train: 96,
};
/**
 * Metres of straight road between the end of a stop and any crossing, small streets too: what it should
 * be, and the least. A tram also has a ramp and a zebra there.
 */
export const OFF_CROSSING: Record<OnRoad, readonly [far: number, close: number]> = {
  tram: [24, 15],
  express: [12, 5],
  bus: [18, 10],
};
