/** The speed test: the same flight on every device, so the numbers can be compared. */
import type { Camera } from "../draw/index";

export interface SpeedResult {
  /** Frames per second over the whole flight. */
  average: number;
  /** Frames per second during the slowest 1% of the frames. */
  low: number;
  /** The longest frame, in milliseconds. */
  worst: number;
}

export const FLIGHT_MS = 14_000;

/** Whole map, down to the street, along the streets, and back up. `t` runs from 0 to 1. */
export function flight(t: number, all: Camera, street: Camera): Camera {
  const ease = (v: number) => v * v * (3 - 2 * v);
  // Zooming looks even when the height changes by the same factor every moment.
  const mix = (v: number): Camera => {
    const height = all.height * (street.height / all.height) ** v;
    const k = (all.height - height) / Math.max(1, all.height - street.height);
    return { x: all.x + (street.x - all.x) * k, y: all.y + (street.y - all.y) * k, height };
  };
  if (t < 0.35) return mix(ease(t / 0.35));
  if (t < 0.75) {
    const along = (t - 0.35) / 0.4;
    return { ...street, x: street.x + along * 900, height: street.height * (1 + along * 2.5) };
  }
  const end = { x: street.x + 900, y: street.y, height: street.height * 3.5 };
  const back = ease((t - 0.75) / 0.25);
  const height = end.height * (all.height / end.height) ** back;
  const k = (height - end.height) / Math.max(1, all.height - end.height);
  return { x: end.x + (all.x - end.x) * k, y: end.y + (all.y - end.y) * k, height };
}

export function score(frames: number[]): SpeedResult {
  if (frames.length === 0) return { average: 0, low: 0, worst: 0 };
  const sorted = [...frames].sort((a, b) => b - a);
  const slow = sorted.slice(0, Math.max(1, Math.round(frames.length / 100)));
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  return {
    average: Math.round(1000 / mean(frames)),
    low: Math.round(1000 / mean(slow)),
    worst: Math.round(sorted[0] as number),
  };
}
