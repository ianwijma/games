/**
 * What of a frame's wishes plays (spec 4, "Limits"): how loud and where a sound at a place is, the
 * gap between two of one effect, your own before the others, the nearest first. Pure: no audio, no
 * clock; the caller gives the time. The voice cap is the player's job, which knows what still plays.
 */
import { SOUND } from "../../tuning";
import type { EffectName } from "./effects";

/** One sound somebody wants now. `distance` is in tiles from the listener (0 for your own). */
export interface Wish {
  name: EffectName;
  own: boolean;
  volume: number;
  pan: number;
  distance: number;
}

/** The least ms between two sounds of one effect, own and others counted apart. */
export const GAP_MS = 60;
const GAPS: Partial<Record<EffectName, number>> = { step: 90, place: 80, remove: 80, turn: 80 };

/** How far a sound reaches to the side: pan 0.7 at the edge of hearing. */
const PAN_REACH = 0.7;

/** Volume 0 to 1 of a sound `distance` tiles away: 1 at your feet, 0 at the edge of hearing. */
export function volumeAt(distance: number): number {
  const rest = 1 - distance / SOUND.hearingTiles;
  return rest > 0 ? rest ** 1.5 : 0;
}

/** Pan -0.7 to 0.7 of a sound `dx` tiles to the right of the listener. */
export function panAt(dx: number): number {
  return Math.max(-PAN_REACH, Math.min(PAN_REACH, (dx / SOUND.hearingTiles) * PAN_REACH));
}

/** Sets `w` to a sound at (x, y) heard from (lx, ly), both in tiles. Returns `w`. */
export function placeWish(
  w: Wish,
  name: EffectName,
  own: boolean,
  lx: number,
  ly: number,
  x: number,
  y: number,
): Wish {
  const dx = x - lx;
  const dy = y - ly;
  const distance = Math.hypot(dx, dy);
  w.name = name;
  w.own = own;
  w.distance = distance;
  w.volume = volumeAt(distance);
  w.pan = panAt(dx);
  return w;
}

/** Sets `w` to a sound at your own feet, or one of the game itself: full volume, in the middle. */
export function plainWish(w: Wish, name: EffectName, own = true): Wish {
  w.name = name;
  w.own = own;
  w.distance = 0;
  w.volume = 1;
  w.pan = 0;
  return w;
}

export interface Mixer {
  /**
   * The wishes of one frame that play at `now` (ms): your own first, then the nearest. Silent ones
   * (out of hearing) and ones too soon after the last of their effect are left out. The array is
   * the mixer's own and is used again by the next call.
   */
  mix(wishes: readonly Wish[], now: number): readonly Wish[];
  /** Forgets the gaps. */
  reset(): void;
}

export function createMixer(): Mixer {
  /** When each effect last played, for yours and for the others'. */
  const lastOwn = new Map<EffectName, number>();
  const lastOther = new Map<EffectName, number>();
  const order: Wish[] = [];
  const out: Wish[] = [];

  /** Yours first, then the nearest. */
  const before = (a: Wish, b: Wish): boolean => (a.own !== b.own ? a.own : a.distance < b.distance);

  return {
    mix(wishes, now) {
      out.length = 0;
      if (wishes.length === 0) return out;
      order.length = 0;
      for (const w of wishes) {
        if (w.volume <= 0) continue;
        // Insertion sort, stable: a frame has a handful of wishes.
        let at = order.length;
        order.push(w);
        while (at > 0 && before(w, order[at - 1] as Wish)) {
          order[at] = order[at - 1] as Wish;
          at--;
        }
        order[at] = w;
      }
      for (const w of order) {
        const last = w.own ? lastOwn : lastOther;
        const was = last.get(w.name);
        const gap = GAPS[w.name] ?? GAP_MS;
        // A clock that went back (a new page time) is not a reason to stay silent.
        if (was !== undefined && now >= was && now - was < gap) continue;
        last.set(w.name, now);
        out.push(w);
      }
      return out;
    },
    reset() {
      lastOwn.clear();
      lastOther.clear();
    },
  };
}
