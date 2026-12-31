/**
 * Free samples in a warehouse club (feedback 358): a few stands along the way through the shop, each with somebody behind it who hands
 * out one small bite. Where they stand is here. Taking one is in `play/samples.ts`. No screen, no dice of its own.
 */
import { CELL, KEPT, SOLID } from "./cells";
import type { Furnisher } from "./furnisher";
import { type Fixture, THING_SIZE } from "./kind";
import type { Room } from "./room";
import type { Placed, Point, Rect, Stand, Turn } from "./spots";

export interface Tasting {
  rect: Rect;
  /** Where whoever hands them out stands, and where somebody takes one. */
  serve: Stand;
  take: Stand;
  /** What is on it, as a number from 0 to 1. */
  dice: number;
}

/** Metres from its edge to who stands behind it, and to who takes something. */
const [BEHIND, BEFORE] = [0.5, 0.6];
/** Which way every turn looks: to the street, right, to the back, left. */
const LOOKS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
/** Cells that stay free before it, behind it and beside it: whoever works there can walk round. */
const [FRONT, BACK, ASIDE] = [3, 2, 2];
/** Metres from a till at least, so nobody pays at a stand, and from one stand to the next. */
const [TILL, APART] = [6.5, 8];
/** How many spots it looks at before it gives up. */
const TRIES = 900;

function standOf({ a0, a1, b0, b1, turn, dice }: Placed): Tasting {
  const [da, db] = LOOKS[turn];
  const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
  const half = da !== 0 ? (a1 - a0) / 2 : (b1 - b0) / 2;
  const at = (far: number): Point => ({ a: a + da * far, b: b + db * far });
  return {
    rect: { a0, a1, b0, b1 },
    serve: { ...at(-half - BEHIND), da, db },
    take: { ...at(half + BEFORE), da: -da, db: -db },
    dice,
  };
}

const known = new WeakMap<Room, readonly Tasting[]>();
/** Every stand in a room. The same ones every time, so whoever stands behind one can be found by their post. */
export function tastingsOf(room: Room): readonly Tasting[] {
  let own = known.get(room);
  if (!own) {
    own = room.things.filter((t) => t.thing === "samples").map(standOf);
    known.set(room, own);
  }
  return own;
}

/**
 * Puts `wanted` of them on the floor, right beside where everybody walks to the back, so you cannot miss them. This comes before
 * the racks, that take all the room there is. `end`: the row where the shop ends.
 */
export function putTastings(f: Furnisher, thing: Fixture, wanted: number, end: number) {
  const { grid, room, rng } = f;
  const [long, deep] = THING_SIZE[thing.thing];
  const placed: Point[] = [];
  for (let k = 0; k < TRIES && placed.length < wanted; k++) {
    const turn = rng.int(4) as Turn;
    const [da, db] = LOOKS[turn];
    const [w, d] = da === 0 ? [long / CELL, deep / CELL] : [deep / CELL, long / CELL];
    const [i, j] = [rng.int(Math.max(1, grid.cols - w)), rng.int(Math.max(1, end - d))];
    const at = { a: grid.a0 + (i + w / 2) * CELL, b: grid.b0 + (j + d / 2) * CELL };
    const isNear = (p: Point, far: number) => Math.hypot(p.a - at.a, p.b - at.b) < far;
    if (room.tills.some((t) => isNear(t.pay, TILL))) continue;
    if (placed.some((p) => isNear(p, APART))) continue;
    /** Cells it needs on the side that lies this way: before it, behind it, or beside it. */
    const needs = (x: number, y: number) => {
      const ahead = x * da + y * db;
      return ahead > 0 ? FRONT : ahead < 0 ? BACK : ASIDE;
    };
    const [i0, i1] = [i - needs(-1, 0), i + w + needs(1, 0)];
    const [j0, j1] = [j - needs(0, -1), j + d + needs(0, 1)];
    if (j1 > end || !grid.all(i0, j0, i1, j1, (c) => c !== SOLID)) continue;
    // Whoever walks through the shop comes right past its front.
    const [fi, fj] = [da > 0 ? i + w : da < 0 ? i0 : i, db > 0 ? j + d : db < 0 ? j0 : j];
    const [fw, fd] = da === 0 ? [w, FRONT] : [FRONT, d];
    if (grid.all(fi, fj, fi + fw, fj + fd, (c) => c !== KEPT)) continue;
    if (!f.try(thing, i, j, turn, { front: FRONT, round: 1 })) continue;
    grid.fill(i0, j0, i1, j1, KEPT, false);
    placed.push(at);
  }
}
