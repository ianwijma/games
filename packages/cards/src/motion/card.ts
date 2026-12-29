/** How a card moves: out of the shoe, over the table, turned over, and away. Pure. */
import {
  abs,
  clamp,
  glide,
  type Hit,
  hypot,
  lie,
  type Move,
  max,
  mix,
  PI,
  type Pose,
  type Spot,
  sin,
  smooth,
  tremble,
  turnTo,
} from "./move";

/** A real one: 63 by 88 mm. The thickness is four times that of a real card, or nobody sees it. */
export const CARD = { width: 6.3, long: 8.8, thick: 0.12, corner: 0.32 } as const;

/** The part of the way in which it is in the air. After that it slides on over the cloth. */
const FLIES = 0.74;
/** How long it trembles after it came down. */
const SETTLES = 0.2;

export interface Slide {
  from: Spot;
  to: Spot;
  /** Seconds until it lies there. Default: by how far it is. */
  seconds?: number;
  /** How high it flies, in centimetres. Default: by how far it is. */
  high?: number;
}

/** A throw of 40 cm takes a third of a second: at first 2.4 metres a second, as a real dealer does. */
export const slideTime = (from: Spot, to: Spot): number =>
  0.2 + hypot(to.x - from.x, to.z - from.z) * 0.0034;

/**
 * A card out of the shoe. It is pulled, flies low over the cloth, bends in the air, turns over when it
 * has to, slaps down, and slides the last bit until friction stops it.
 */
export function slideCard({ from, to, ...how }: Slide): Move {
  const far = hypot(to.x - from.x, to.z - from.z);
  const seconds = how.seconds ?? slideTime(from, to);
  const high = how.high ?? 1.2 + far * 0.055;
  const [start, end] = [lie(from), lie(to)];
  const over = start.roll !== end.roll;
  const turn = turnTo(start.turn, end.turn);
  const down = seconds * FLIES;
  const speed = far / seconds;
  const loud = clamp(0.35 + speed / 260);
  const hits: Hit[] = [
    { what: "pull", after: 0, loud: 0.45 },
    { what: "land", after: down, loud },
  ];
  return {
    ...{ lasts: seconds + SETTLES, there: seconds, ends: to, hits },
    at(s) {
      const way = glide(s / seconds);
      const air = clamp(s / down);
      // It goes over late and quickly, so it comes down with a slap.
      const part = clamp((air - 0.12) / 0.88);
      const roll = mix(start.roll, end.roll, over ? part * (0.35 + 0.65 * part) : 0);
      const size = mix(start.size, end.size, smooth(s / seconds));
      const wing = (CARD.width / 2) * size * abs(sin(roll));
      const lift = high * sin(PI * air ** 0.8);
      const after = s - down;
      const wind = after < 0 ? sin(PI * air) : 0;
      // In the air it bends away from where it goes. On the cloth it springs back a little.
      const bend = wind * (over ? 0.55 * sin(roll) : -0.32) + tremble(after, 0.045, 0.1) * 0.11;
      return {
        ...{ x: mix(start.x, end.x, way), z: mix(start.z, end.z, way) },
        y: mix(start.y, end.y, air) + max(wing, lift * 0.6 + wing * 0.8) * (after < 0 ? 1 : 0),
        ...{ turn: mix(start.turn, turn, way), roll, size },
        ...{ lean: 0, leans: 0, bend, peel: 0 },
      };
    },
  };
}

/** The part of the time after which a tense card has only shown its edge, and how far it is up then. */
const [HOLDS, SHOWS] = [0.7, 0.4] as const;

/**
 * A card that lies face down is turned over from the edge near you. `tense`, from 0 to 1: how long it
 * hangs there with only its edge in sight before it falls over. What was near you is then far away, so
 * it ends half turned round: lay it down with a turn of minus half a circle, and it ends straight.
 */
export function turnCard(at: Spot, seconds: number, tense = 0): Move {
  const down = seconds * 0.94;
  const ends: Spot = { ...at, turn: (at.turn ?? 0) + PI, faceDown: false };
  const [start, end] = [lie({ ...at, faceDown: true }), lie(ends)];
  return {
    ...{ lasts: seconds + SETTLES, there: seconds, ends },
    hits: [
      { what: "turn", after: seconds * (tense > 0 ? HOLDS : 0.1) * 0.98, loud: 0.3 },
      { what: "land", after: down, loud: 0.5 + tense * 0.35 },
    ],
    at(s) {
      if (s >= down) return { ...end, bend: tremble(s - down, 0.05, 0.11) * 0.14 };
      const t = clamp(s / down);
      const plain = t * t * (1.6 - 0.6 * t);
      // Up slowly, slower and slower, and then all at once.
      const slow =
        t < HOLDS
          ? SHOWS * (1 - (1 - t / HOLDS) ** 2.2)
          : SHOWS + (1 - SHOWS) * ((t - HOLDS) / (1 - HOLDS)) ** 1.7;
      return { ...start, peel: clamp(mix(plain, slow, tense), 0.0001, 0.9999) };
    },
  };
}

/** A card that lies there makes room, or goes to another place. Over the cloth, never in the air. */
export function shiftCard(from: Spot, to: Spot, seconds = 0.2): Move {
  const [start, end] = [lie(from), lie(to)];
  const turn = turnTo(start.turn, end.turn);
  return {
    ...{ lasts: seconds, there: seconds, ends: to, hits: [] },
    at(s) {
      const way = glide(s / seconds, 0.3);
      const pose: Pose = { ...end };
      for (const key of ["x", "y", "z", "size"] as const) {
        pose[key] = mix(start[key], end[key], way);
      }
      pose.turn = mix(start.turn, turn, way);
      return pose;
    },
  };
}

/** Taken away at the end of a round: it is picked up at one side and goes over on its back. */
export function sweepCard(from: Spot, to: Spot, seconds = 0.34): Move {
  const ends: Spot = { ...to, faceDown: true };
  const [start, end] = [lie(from), lie(ends)];
  const turn = turnTo(start.turn, end.turn);
  return {
    ...{ lasts: seconds, there: seconds, ends },
    hits: [{ what: "sweep", after: 0, loud: 0.3 }],
    at(s) {
      const t = clamp(s / seconds);
      const way = smooth(t);
      const roll = mix(start.roll, end.roll, smooth(t * 1.25));
      const size = mix(start.size, end.size, way);
      return {
        ...{ x: mix(start.x, end.x, way), z: mix(start.z, end.z, way) },
        y: mix(start.y, end.y, way) + (CARD.width / 2) * size * abs(sin(roll)) + 1.4 * sin(PI * t),
        ...{ turn: mix(start.turn, turn, way), roll, size },
        ...{ lean: 0, leans: 0, bend: 0.4 * sin(PI * t), peel: 0 },
      };
    },
  };
}
