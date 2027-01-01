/**
 * An engine before a building of paper, and two firefighters beside it, for the tests of who goes in there with a hose. The building is that
 * of `testfire.ts`. The floors they walk on, the way over those, the way round a building and round a car: all of that is the game's own.
 * What the fire brigade does itself (`traffic/brigade.ts`) is left out: a test says in every tick what it asks for.
 */
import { parked } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import type { House } from "../../map/finder";
import type { Spot } from "../../play/between";
import type { Floor } from "../../play/floor";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Nearby } from "../../play/nearby";
import type { Town } from "../../play/town";
import { wayRound } from "../../play/town/blows";
import type { Unit } from "../../shops/unit";
import { inUnit } from "../../shops/units";
import type { Body } from "../../traffic/body";
import type { Blaze, Run } from "../../traffic/brigade";
import type { Walker } from "../../traffic/walker";
import { Hoses } from "./rules-hoses";
import { paperFire } from "./testfire";

/** Seconds between two times that the fire brigade asks. */
export const TICK = 0.1;
const short = (v: number) => Math.round(v * 10) / 10 || 0;

export function paperHoses() {
  const p = paperFire();
  const loose: Loose[] = [];
  /** What stands round whoever asks: nothing, until a test puts something there. */
  const near = { kerbs: [] as Kerb[], wallsAt: () => [] as unknown[] };
  const people = { walkers: [] as Walker[] };
  Object.assign(p.flow, { people });
  const town = Object.assign(p.town, {
    ...{ loose, systems: { fire: { spread: p.spread } } },
    around: () => near as unknown as Nearby,
    wayRound: (w: Spot & Walker, to: Spot, by: Nearby | null): Spot | null =>
      wayRound(town as unknown as Town, w, to, by),
  });
  const hoses = new Hoses(town as unknown as Town);

  /** An engine before a building, so many metres along its front and so far back, that looks along it. One on each side of it gets out. */
  function engine(h: House, a: number, b: number, many = 2): Run {
    const [x, y] = p.inHouse(h, a, b);
    const body = { x, y, dx: h.ux, dy: h.uy, long: 8.7, wide: 2.6 } as Body;
    const crew = [-1, 1].slice(0, many).map((side): Walker => {
      const own = {
        ...{ x: x + h.ux * 2.6 - h.uy * side * 1.85, y: y + h.uy * 2.6 + h.ux * side * 1.85 },
        ...{ dx: 1, dy: 0, v: 0, steps: 0, low: 0, state: "work", kind: { name: "firefighter" } },
        ...{ hurt: false, dazed: 0, duty: false, hired: false, indoors: null, foe: null },
      } as unknown as Walker;
      people.walkers.push(own);
      return own;
    });
    const blaze = p.spread.blazes.find((o) => o.house === h) as Blaze;
    return { b: body, blaze, x: blaze?.x, y: blaze?.y, since: p.flow.now, crew, spent: false };
  }
  /** Where somebody is: on the street in metres from the left front corner of that building, or in a shop in those of its room. */
  function where(w: Walker, h: House): string {
    if (w.indoors) {
      const { unit } = w.indoors as unknown as Floor;
      const { a, b } = inUnit(unit, w.x, w.y);
      return `${p.nameOf(unit)} ${short(a)},${short(b)}`;
    }
    const [dx, dy] = [w.x - h.x, w.y - h.y];
    const [a, b] = [dx * h.ux + dy * h.uy + h.width / 2, dy * h.ux - dx * h.uy + h.depth / 2];
    return `street ${short(a)},${short(b)}`;
  }
  const tick = () => {
    p.flow.now += TICK;
    p.town.now += TICK;
    // As in the game: in every step of the traffic it is a new list, with the same people in it.
    people.walkers = [...people.walkers];
  };
  return {
    ...p,
    ...{ town, hoses, near, loose, people, engine, where, tick },
    /** They work for so many seconds, tick by tick. `each`: after every one. It stops when that gives true. Gives the seconds. */
    works(run: Run, seconds: number, each?: (after: number) => unknown): number {
      const many = Math.round(seconds / TICK);
      for (let k = 1; k <= many; k++) {
        tick();
        hoses.works(run);
        if (each?.(k * TICK) === true) return k * TICK;
      }
      return seconds;
    },
    /** They go back, until everybody is there or so many seconds are over. */
    back(run: Run, seconds: number, each?: (after: number) => unknown): number {
      const many = Math.round(seconds / TICK);
      for (let k = 1; k <= many; k++) {
        tick();
        const done = hoses.back(run);
        if (each?.(k * TICK) === true || done) return k * TICK;
      }
      return seconds;
    },
    /**
     * More engines at once, as the fire brigade does it: one after the other in the same tick, and each is asked for what it is at. `each`:
     * after every tick. It stops when that gives true.
     */
    both(
      runs: readonly (readonly [Run, "works" | "back"])[],
      seconds: number,
      each?: (after: number) => unknown,
    ): number {
      const many = Math.round(seconds / TICK);
      for (let k = 1; k <= many; k++) {
        tick();
        for (const [run, what] of runs) hoses[what](run);
        if (each?.(k * TICK) === true) return k * TICK;
      }
      return seconds;
    },
    /** Somebody who looks into a shop, or at the street. */
    looksAt: (u: Unit | null) => ({
      shop: u ? p.numberOf(u) : 0,
      hero: { x: u?.x ?? 0, y: u?.y ?? 0 } as never,
    }),
    /** A car in the way, standing still. */
    car(h: House, a: number, b: number, turn = 0): Loose {
      const [x, y] = p.inHouse(h, a, b);
      const own = parked(vehicleOf("merrow"), x, y, Math.atan2(h.uy, h.ux) + turn);
      const one = { ...own, h: 0 } as unknown as Loose;
      loose.push(one);
      return one;
    },
  };
}
export type PaperHoses = ReturnType<typeof paperHoses>;
