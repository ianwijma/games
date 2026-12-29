import type { Point } from "@games/stage";
import { type Box, HEAD, POSE } from "./engine";

/** Numbers for each thing that is drawn: x y z, and the turn as x y z w. */
export const PLACE = 7;

/** Where everything is at one moment. */
export interface Places {
  /** The top of the rope, on the rail, and its end at the claw. */
  rail: Point;
  tied: Point;
  /** `PLACE` numbers for every part of the claw. */
  claw: Float32Array;
  /** By kind: `PLACE` numbers for each toy of it. */
  toys: readonly { data: Float32Array; count: number }[];
}

export interface Motion {
  /** After every step of the box. */
  keep(box: Box): void;
  /** Where everything is, `part` (0 to 1) of the way from the step before to the last one. */
  between(part: number): Places;
}

const grown = (old: Float32Array, size: number) => {
  if (old.length >= size) return old;
  const more = new Float32Array(Math.max(size, old.length * 2));
  more.set(old);
  return more;
};

/**
 * The last two moments of a box. A screen and the physics do not tick together, so the picture shows a
 * place in between. Without this everything seems to shake.
 */
export function createMotion(): Motion {
  let was: Float32Array = new Float32Array(0);
  let is: Float32Array = new Float32Array(0);
  let who = new Uint32Array(0);
  let hand = 0;
  let places = 0;
  const kinds: { data: Float32Array; count: number }[] = [];
  const claw = new Float32Array(16 * PLACE);

  /** The pose at `o`, somewhere on its way, into `out`. */
  const put = (o: number, part: number, out: Float32Array, to: number) => {
    const [a, b] = [(k: number) => was[o + k] as number, (k: number) => is[o + k] as number];
    for (let k = 0; k < 3; k++) out[to + k] = a(k) + (b(k) - a(k)) * part;
    // A turn has two names, q and -q. Go the short way.
    const same = a(3) * b(3) + a(4) * b(4) + a(5) * b(5) + a(6) * b(6) >= 0;
    let long = 0;
    for (let k = 3; k < 7; k++) {
      const v = a(k) * (1 - part) + b(k) * (same ? part : -part);
      out[to + k] = v;
      long += v * v;
    }
    const l = 1 / (Math.sqrt(long) || 1);
    for (let k = 3; k < 7; k++) out[to + k] = (out[to + k] as number) * l;
  };

  return {
    keep(box) {
      const before = places;
      const first = is.length === 0;
      places = box.places;
      hand = box.facts.claw.length;
      const size = HEAD + (hand + places) * POSE;
      [was, is] = [grown(is, size), grown(was, size)];
      is.set(box.poses());
      const now = box.serials();
      if (who.length < places) {
        const more = new Uint32Array(places * 2);
        more.set(who);
        who = more;
      }
      if (first) was.set(is.subarray(0, HEAD + hand * POSE));
      for (let i = 0; i < places; i++) {
        // Another toy in the same place has no past.
        const o = HEAD + (hand + i) * POSE;
        if (i >= before || who[i] !== now[i]) was.set(is.subarray(o, o + POSE), o);
        who[i] = now[i] as number;
      }
    },
    between(part) {
      for (const some of kinds) some.count = 0;
      const mix = (k: number) => {
        const a = was[k] as number;
        return a + ((is[k] as number) - a) * part;
      };
      for (let k = 0; k < hand; k++) put(HEAD + k * POSE, part, claw, k * PLACE);
      for (let i = 0; i < places; i++) {
        const o = HEAD + (hand + i) * POSE;
        const kind = is[o + 7] as number;
        if (kind < 0) continue;
        while (kinds.length <= kind) kinds.push({ data: new Float32Array(8 * PLACE), count: 0 });
        const some = kinds[kind] as (typeof kinds)[number];
        some.data = grown(some.data, (some.count + 1) * PLACE);
        put(o, part, some.data, some.count++ * PLACE);
      }
      return {
        rail: [mix(0), mix(1), mix(2)],
        tied: [mix(3), mix(4), mix(5)],
        claw: claw.subarray(0, hand * PLACE),
        toys: kinds,
      };
    },
  };
}
