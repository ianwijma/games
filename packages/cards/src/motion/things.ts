/**
 * Everything that lies on a table, and which way each thing goes when: a list of moves for each of
 * them. Ask it for any moment. It knows no game and has no clock. Pure.
 */
import { type Hit, type Move, type Pose, type Spot, still } from "./move";

export interface Thing<K extends string = string> {
  /** Every thing has a name of its own. */
  readonly id: string;
  readonly kind: K;
  face: number;
  track: { at: number; move: Move }[];
  /** From here on it is not there any more. */
  gone: number;
}
/** A thing at one moment. */
export interface Piece<K extends string = string> {
  id: string;
  kind: K;
  face: number;
  pose: Pose;
}
export interface HeardAt extends Hit {
  /** Where on the table it was. */
  x: number;
}

/** The place in the list of the last one that has begun, or -1. */
export function begun(all: readonly { at: number }[], now: number): number {
  let k = all.length - 1;
  while (k >= 0 && (all[k] as { at: number }).at > now) k--;
  return k;
}
/** Where it lies when all its moves are done. */
export const endOf = (thing: Thing): Spot => thing.track.at(-1)?.move.ends ?? { x: 0, z: 0 };

export interface Things<K extends string> {
  /** It is there from this moment on, and comes with this move. */
  add(kind: K, face: number, at: number, move: Move): Thing<K>;
  /** Everything that is there or still to come. */
  all(): Thing<K>[];
  at(now: number): Piece<K>[];
  /** Everything that is heard after `from`, up to and with `to`. */
  heard(from: number, to: number): HeardAt[];
  /** What is gone does not have to be remembered. */
  forget(now: number): void;
  /** Everything lies where its last move ends, and has done so since then. */
  settle(at: number): void;
  clear(): void;
}

export function createThings<K extends string>(): Things<K> {
  let things: Thing<K>[] = [];
  let count = 0;
  return {
    add(kind, face, at, move) {
      const track = [{ at, move }];
      const thing: Thing<K> = {
        ...{ id: `${kind}${count++}`, kind, face, track, gone: Number.POSITIVE_INFINITY },
      };
      things.push(thing);
      return thing;
    },
    all: () => things,
    at(now) {
      const out: Piece<K>[] = [];
      for (const { id, kind, face, track, gone } of things) {
        const step = track[begun(track, now)];
        if (step && gone > now) out.push({ id, kind, face, pose: step.move.at(now - step.at) });
      }
      return out;
    },
    heard(from, to) {
      const out: HeardAt[] = [];
      for (const { track } of things) {
        for (const { at, move } of track) {
          for (const hit of move.hits) {
            const when = at + hit.after;
            if (when > from && when <= to) out.push({ ...hit, x: move.at(hit.after).x });
          }
        }
      }
      return out;
    },
    forget(now) {
      things = things.filter((t) => t.gone > now - 1);
    },
    settle(at) {
      things = things.filter((t) => t.gone === Number.POSITIVE_INFINITY);
      for (const thing of things) thing.track = [{ at, move: still(endOf(thing)) }];
    },
    clear() {
      things = [];
    },
  };
}
