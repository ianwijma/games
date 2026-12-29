/** The brass cup that lies over what somebody chose, and how it moves. Pure. */
import {
  clamp,
  hypot,
  lie,
  type Move,
  mix,
  PI,
  type Spot,
  sin,
  smooth,
  tremble,
} from "../motion/move";

/** Over a stack of eight chips it fits just. Centimetres. */
export const CUP = { radius: 2.7, high: 3.5 } as const;

/** Picked up, and put down over something: always the same, whatever is under it. */
export function coverCup(from: Spot, to: Spot, seconds = 0.3): Move {
  const [start, end] = [lie(from), lie(to)];
  const high = 2.4 + hypot(end.x - start.x, end.z - start.z) * 0.12;
  const down = seconds * 0.9;
  return {
    ...{ lasts: seconds + 0.12, there: seconds, ends: to },
    hits: [{ what: "felt", after: down, loud: 0.7, pitch: 0.8 }],
    at(s) {
      const t = clamp(s / down);
      const way = smooth(t);
      return {
        ...end,
        ...{ x: mix(start.x, end.x, way), z: mix(start.z, end.z, way) },
        y: mix(start.y, end.y, way) + high * end.size * sin(PI * t ** 0.85),
        size: mix(start.size, end.size, way),
        // A bit of a wobble when it stands.
        ...{ lean: s < down ? 0.12 * sin(PI * t) : 0.05 * Math.abs(tremble(s - down, 0.04, 0.1)) },
        leans: 0.4,
      };
    },
  };
}

/** Straight up, so all can see what is under it, and then back to its place. */
export function liftCup(from: Spot, to: Spot, seconds = 0.62): Move {
  const [start, end] = [lie(from), lie(to)];
  const high = CUP.high * 1.7 * start.size;
  return {
    ...{ lasts: seconds + 0.12, there: seconds, ends: to },
    hits: [
      { what: "chip", after: 0.02, loud: 0.5, pitch: 0.7 },
      { what: "felt", after: seconds, loud: 0.35, pitch: 0.8 },
    ],
    at(s) {
      const t = clamp(s / seconds);
      // Up in the first third, over in the middle, and down.
      const up = smooth(t / 0.3) * (1 - smooth((t - 0.62) / 0.38));
      const way = smooth((t - 0.22) / 0.6);
      return {
        ...end,
        ...{ x: mix(start.x, end.x, way), z: mix(start.z, end.z, way) },
        ...{ y: high * up, size: mix(start.size, end.size, way) },
        ...{ lean: 0.35 * smooth(t / 0.3) * (1 - smooth((t - 0.6) / 0.3)), leans: PI / 2 },
      };
    },
  };
}
