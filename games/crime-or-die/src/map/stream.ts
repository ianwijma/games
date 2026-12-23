/** The middle line of a river or a storm channel, as something to measure along and across. */
import type { Point } from "./extras";
import { clamp } from "./num";
import { WATER_STRIDE, type Water } from "./types";

/** Places along the water are point numbers, with a fraction for in between. */
export class Stream {
  readonly count: number;
  constructor(readonly water: Water) {
    this.count = water.line.length / WATER_STRIDE;
  }
  private get(i: number, k: number): number {
    return this.water.line[clamp(i, 0, this.count - 1) * WATER_STRIDE + k] as number;
  }
  private mix(at: number, k: number): number {
    const i = clamp(Math.floor(at), 0, this.count - 2);
    const a = this.get(i, k);
    return a + (this.get(i + 1, k) - a) * (at - i);
  }
  /** Which way the water runs, as a direction. */
  way(at: number): Point {
    const i = clamp(Math.floor(at), 0, this.count - 2);
    const t = clamp(at - i, 0, 1);
    const one = this.wayAt(i);
    const two = this.wayAt(i + 1);
    const [x, y] = [one[0] + (two[0] - one[0]) * t, one[1] + (two[1] - one[1]) * t];
    const len = Math.sqrt(x * x + y * y) || 1;
    return [x / len, y / len];
  }
  private wayAt(i: number): Point {
    const x = this.get(i + 1, 0) - this.get(i - 1, 0);
    const y = this.get(i + 1, 1) - this.get(i - 1, 1);
    const len = Math.sqrt(x * x + y * y) || 1;
    return [x / len, y / len];
  }
  half(at: number): number {
    return this.mix(at, 2);
  }
  /** `off` metres to the left of the middle line. Less than 0 is to the right. */
  spot(at: number, off: number): Point {
    const k = off >= 0 ? 3 : 5;
    const far = Math.abs(off);
    return [
      this.mix(at, 0) + this.mix(at, k) * far,
      this.mix(at, 1) + this.mix(at, k + 1) * far,
    ];
  }
  /** Metres between point i and the next one. */
  step(i: number): number {
    const x = this.get(i + 1, 0) - this.get(i, 0);
    const y = this.get(i + 1, 1) - this.get(i, 1);
    return Math.sqrt(x * x + y * y) || 1;
  }
}
