/** Puts things on the floor of a shop, where there is room for them. */
import type { Rng } from "../map/num";
import { CELL, FREE, KEPT, SOLID } from "./cells";
import type { Grid } from "./grid";
import { type Fixture, THING_SIZE } from "./kind";
import type { Room } from "./room";
import type { Placed, Turn } from "./spots";

export class Furnisher {
  readonly things: Placed[] = [];
  readonly grid: Grid;
  constructor(
    readonly room: Room,
    readonly rng: Rng,
  ) {
    this.grid = room.grid;
  }

  /** Puts a thing on the grid when the floor is free, and in front of it too. */
  try(
    f: Fixture,
    i: number,
    j: number,
    turn: Turn,
    clear: { front: number; round: number },
    keep = false,
  ): boolean {
    const { grid } = this;
    const [long, deep, high] = THING_SIZE[f.thing];
    const [w, d] = turn % 2 === 0 ? [long, deep] : [deep, long];
    const [n, m] = [Math.round(w / CELL), Math.round(d / CELL)];
    if (!grid.all(i, j, i + n, j + m, (c) => c === FREE || (keep && c === KEPT))) return false;
    const { front, round } = clear;
    if (round > 0) {
      const notSolid = (c: number) => c !== SOLID;
      if (!grid.all(i - round, j - round, i + n + round, j + m + round, notSolid)) return false;
    }
    if (front > 0) {
      const strip = (
        [
          [i, j - front, i + n, j],
          [i + n, j, i + n + front, j + m],
          [i, j + m, i + n, j + m + front],
          [i - front, j, i, j + m],
        ] as const
      )[turn];
      if (!grid.all(...strip, (c) => c !== SOLID)) return false;
      grid.fill(...strip, KEPT, false);
    }
    grid.fill(i, j, i + n, j + m, SOLID);
    const [a0, b0] = [grid.a0 + i * CELL, grid.b0 + j * CELL];
    this.things.push({
      thing: f.thing,
      turn,
      a0,
      a1: a0 + w,
      b0,
      b1: b0 + d,
      high,
      dice: this.rng.next(),
      tone: f.tone,
      behind: b0 > this.room.split,
    });
    return true;
  }
}
