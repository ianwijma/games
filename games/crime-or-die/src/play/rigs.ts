/**
 * What the town has to do with somebody who works a crane or drives a forklift: what a hook finds at a spot, and what the owner's device
 * believes of it. How a hook moves is in `machines.ts`: that is theirs alone. What comes off a pile and what is below something that falls
 * is of the town itself: `unstack` and `crush` in `town/lifting.ts`. No screen.
 */
import { inBox } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { boxesOf } from "./boxes";
import type { Guest } from "./guest";
import type { Loose } from "./loose";
import { boxOfKerb } from "./nearby";
import type { Town } from "./town";

/** The crane somebody works or the forklift they drive, and what they lifted with it. */
export interface Rig {
  /** The key of the crane. Empty: it is a forklift, or the big grabber of the harbour. */
  crane: string;
  /** Where the hook hangs: on the crane, and on the map. */
  turn: number;
  out: number;
  high: number;
  x: number;
  y: number;
  load: {
    ref: string;
    x: number;
    y: number;
    h: number;
    dir: number;
    vx: number;
    vy: number;
  } | null;
}
/** Somebody who plays, as the owner's device knows them. */
interface Lifter extends Guest {
  /** The crane they work or the forklift they drive, and what the town has on it. */
  rig: Rig | null;
  load: Loose | null;
}

/** Whether a hook at a height is about at the top of something. */
const touches = (top: number, h: number) => h < top + 0.8;

export class Docks {
  /**
   * Nothing of it runs by itself: everybody calls it by name, so it has no line in the lists of `systems.ts`. Without a word that it shares
   * with `System` the compiler takes it for something else. Only a type: there is no such field.
   */
  declare readonly step?: never;
  constructor(protected readonly town: Town) {}

  /** What a hook or a fork finds at a spot, `h` metres up: it comes loose there. */
  liftable(x: number, y: number, h: number): Loose | null {
    const { town } = this;
    for (const k of town.nearTo(x, y)?.kerbs ?? []) {
      if (Math.abs(k.x - x) + Math.abs(k.y - y) > 16) continue;
      if (k.what === "car") {
        const v = town.stands.vehicleAt(k);
        if (inBox(boxOfKerb(k, v), x, y, 0.3) && touches(k.h + v.high, h)) return town.unpark(k);
      } else if (k.box) {
        const pile = vehicleOf(`steelbox${k.box}`);
        if (inBox(boxOfKerb(k, pile), x, y, 0.3) && touches(pile.high, h)) return town.unstack(k);
      }
    }
    if (h > 4) return null;
    for (const b of town.flow.bodies) {
      if (!b.vehicle || b.kind === "tram" || Math.abs(b.x - x) + Math.abs(b.y - y) > 16) continue;
      if (b.h > 1) continue;
      if (boxesOf(b).some((box) => inBox(box, x, y, 0.3))) return town.outOfTraffic(b);
    }
    return null;
  }

  /** What their page says that they do with a crane or a forklift now. Null: nothing any more. `find`: the car that has this name. */
  lifts(v: Lifter, rig: Rig | null, find: (ref: string) => Loose | null) {
    const { town } = this;
    const { flow } = town;
    const { mine } = flow.works;
    const before = v.rig?.crane;
    if (before && before !== rig?.crane) {
      const own = mine.get(before);
      if (own) mine.set(before, { hook: own.hook, left: flow.time });
      v.rig = null;
    }
    const key = rig?.crane;
    if (key && before !== key) {
      // Somebody else was first, or there is no crane here with that name. Then nothing hangs on it either.
      const { x, y } = v.hero;
      const { machines } = flow.works.near(x - 25, y - 25, x + 25, y + 25);
      const free = mine.get(key)?.left !== null;
      if (!free || !machines.some((m) => m.key === key)) rig = null;
    }
    v.rig = rig;
    if (rig?.crane) {
      const { turn, out, high } = rig;
      mine.set(rig.crane, { hook: { turn, out, high, load: null }, left: null });
    }
    const wish = rig?.load ?? null;
    const found = wish && find(wish.ref);
    const free = found && (found === v.load || (!town.isHeld(found) && !town.driverOf(found)));
    // What they let go of falls from there, and goes on the way it went.
    v.load = free ? found : null;
    if (!v.load || !wish) return;
    const { x, y, h, dir, vx, vy } = wish;
    Object.assign(v.load, { x, y, h, dir, vx, vy, vh: 0, spin: 0, idle: 0, trailer: null, by: v });
  }
}
