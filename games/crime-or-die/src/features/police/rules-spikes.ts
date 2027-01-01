/** Whether a car drove over the spikes that the police put on the road: see `rules-blocks.ts`. No screen. */
import type { Strip } from "./types";

type Spot = { x: number; y: number };
/** Whether a car came over the spikes on its way from one spot to where it is now. One of its wheels is enough. */
export function crosses(o: Strip, from: Spot, car: Spot & { wide: number; long: number }): boolean {
  if (!o.out) return false;
  const [c, s] = [Math.cos(o.dir), Math.sin(o.dir)];
  /** Metres past the strip, and to its side. */
  const at = ({ x, y }: Spot): [number, number] => {
    const [dx, dy] = [x - o.x, y - o.y];
    return [dx * c + dy * s, dy * c - dx * s];
  };
  const [[a0, b0], [a1, b1]] = [at(from), at(car)];
  // Its wheels are at both ends of it.
  const reach = car.long * 0.35;
  if (Math.min(a0, a1) > reach || Math.max(a0, a1) < -reach || Math.hypot(a1 - a0, b1 - b0) > 25) {
    return false;
  }
  const part = a0 === a1 ? 1 : Math.max(0, Math.min(1, -a0 / (a1 - a0)));
  return Math.abs(b0 + (b1 - b0) * part) < o.long / 2 + car.wide / 2;
}
