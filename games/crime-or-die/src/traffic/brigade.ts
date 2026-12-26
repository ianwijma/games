/**
 * The fire brigade. When something burns, an engine drives there over the road like the ambulance does, but not at once: a
 * fire has some time to grow first (feedback 222). It stops close by, two firefighters get out, and it sprays one fire after
 * the other until they are out. Then they get in again and drive off. A whole building can burn too: see `play/spread.ts`.
 */
import { type House, hash } from "../map/index";
import type { Body, Flow } from "./flow";
import { CREW, lookOf } from "./folk";
import type { Walker } from "./people";

const TICK = 0.1;
/** Seconds something burns before anybody calls, and metres the water reaches. */
const [WAIT, REACH] = [20, 26];
/** So many engines at once, and seconds after which one that cannot get there gives up. */
const [MOST, LOST] = [3, 60];

/** Something that burns. Whoever plays keeps the list. */
export interface Blaze {
  x: number;
  y: number;
  /** How high the ground is there, and how high the flames begin. */
  h: number;
  high: number;
  /** Metres across. */
  size: number;
  since: number;
  /** Seconds it still burns when nobody does a thing, and seconds of water it takes. */
  left: number;
  water: number;
  /** A whole building: then `x` and `y` are before its door. */
  house?: House;
  /** Seconds before anybody calls, when it is not as always, and how many engines it takes. */
  calls?: number;
  engines?: number;
}
/** Water on its way: from the cannon to where it lands. */
export interface Jet {
  x: number;
  y: number;
  tx: number;
  ty: number;
}
interface Run {
  b: Body;
  /** What they were called for. */
  blaze: Blaze;
  x: number;
  y: number;
  since: number;
  /** The firefighters, as soon as it stands there. */
  crew: Walker[] | null;
}

/** Where the water lands: on the closest wall of a building. */
function aimAt({ x, y, house: h }: Blaze, from: { x: number; y: number }): [number, number] {
  if (!h) return [x, y];
  const [dx, dy] = [from.x - h.x, from.y - h.y];
  const within = (v: number, long: number) => Math.max(-long / 2, Math.min(long / 2, v));
  const a = within(dx * h.ux + dy * h.uy, h.width);
  const b = within(dy * h.ux - dx * h.uy, h.depth);
  return [h.x + a * h.ux - b * h.uy, h.y + a * h.uy + b * h.ux];
}

export class Brigade {
  runs: Run[] = [];
  jets: Jet[] = [];
  private again = 0;
  private sent = 0;
  constructor(private readonly flow: Flow) {}

  clear() {
    [this.runs, this.jets, this.again] = [[], [], 0];
  }

  step() {
    const { flow } = this;
    const { now, blazes } = flow;
    this.jets = [];
    for (const r of [...this.runs]) this.go(r);
    if (this.runs.length >= MOST || now < this.again) return;
    const next = blazes.find((f) => {
      if (now - f.since <= (f.calls ?? WAIT)) return false;
      const own = this.runs.filter((r) =>
        f.house ? r.blaze === f : Math.hypot(r.x - f.x, r.y - f.y) < REACH * 1.5,
      );
      return own.length < (f.engines ?? 1);
    });
    if (!next) return;
    this.again = now + 2;
    const route = flow.rescue.routeTo(next.x, next.y);
    if (!route) return;
    const b = flow.dispatch("fire-engine", route);
    this.runs.push({ b, blaze: next, x: next.x, y: next.y, since: now, crew: null });
  }

  private go(r: Run) {
    const { flow } = this;
    const { b, blaze } = r;
    // Somebody drove off with it.
    if (!flow.bodies.includes(b)) return this.end(r);
    if (!r.crew) {
      const [tx, ty] = aimAt(blaze, b);
      const close = Math.hypot(b.x - tx, b.y - ty) < REACH - 2;
      const stands = b.stop !== null && b.stop - b.s < 1.5 && b.v < 0.5;
      if (stands || (close && b.still > 2)) {
        b.stop = b.s;
        r.crew = this.getOut(b);
      } else if (flow.now - r.since > LOST || flow.blazes.length === 0) this.end(r);
      return;
    }
    // A building they were called for they can always get at. With a hose, if they have to.
    let next = blaze.house && flow.blazes.includes(blaze) ? blaze : null;
    let least = REACH;
    if (!next) {
      for (const f of flow.blazes) {
        const [tx, ty] = aimAt(f, b);
        const far = Math.hypot(tx - b.x, ty - b.y);
        if (far < least) [next, least] = [f, far];
      }
    }
    if (!next) return this.end(r);
    next.water -= TICK;
    const [tx, ty] = aimAt(next, b);
    this.jets.push({ x: b.x + b.dx, y: b.y + b.dy, tx, ty });
    for (const w of r.crew) {
      if (w.state !== "work") continue;
      const far = Math.hypot(tx - w.x, ty - w.y) || 1;
      [w.v, w.dx, w.dy] = [0, (tx - w.x) / far, (ty - w.y) / far];
    }
  }

  /** One on each side of the engine. */
  private getOut(b: Body): Walker[] {
    return [-1, 1].flatMap((side) => {
      const look = lookOf(CREW.firefighter, hash(++this.sent, side + 2, 5, 79));
      const [along, aside] = [b.long * 0.3, b.wide / 2 + 0.6];
      const x = b.x + b.dx * along - b.dy * side * aside;
      const y = b.y + b.dy * along + b.dx * side * aside;
      const w = this.flow.people.join(x, y, look);
      if (!w) return [];
      w.state = "work";
      return [w];
    });
  }

  private end(r: Run) {
    const { people, bodies } = this.flow;
    r.b.stop = null;
    this.runs = this.runs.filter((o) => o !== r);
    for (const w of r.crew ?? []) {
      if (w.state !== "work") continue;
      // They get in again. When somebody drove off with the engine they walk home.
      if (bodies.includes(r.b)) people.leave(w);
      else w.state = "back";
    }
  }
}
