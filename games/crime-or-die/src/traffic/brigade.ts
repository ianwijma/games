/**
 * The fire brigade. When something burns, an engine drives there over the road like the ambulance does. It
 * stops close by, sprays one fire after the other until they are out, and drives off again.
 */
import type { Body, Flow } from "./flow";

const TICK = 0.1;
/** Seconds something burns before anybody calls, and metres the water reaches. */
const [WAIT, REACH] = [6, 26];
/** So many engines at once, and seconds after which one that cannot get there gives up. */
const [MOST, LOST] = [2, 60];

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
  x: number;
  y: number;
  since: number;
  there: boolean;
}

export class Brigade {
  runs: Run[] = [];
  jets: Jet[] = [];
  private again = 0;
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
    const next = blazes.find(
      (f) =>
        now - f.since > WAIT &&
        !this.runs.some((r) => Math.hypot(r.x - f.x, r.y - f.y) < REACH * 1.5),
    );
    if (!next) return;
    this.again = now + 2;
    const route = flow.rescue.routeTo(next.x, next.y);
    if (!route) return;
    const b = flow.dispatch("fire-engine", route);
    this.runs.push({ b, x: next.x, y: next.y, since: now, there: false });
  }

  private go(r: Run) {
    const { flow } = this;
    const { b } = r;
    // Somebody drove off with it.
    if (!flow.bodies.includes(b)) return this.end(r);
    if (!r.there) {
      const close = Math.hypot(b.x - r.x, b.y - r.y) < REACH - 2;
      const stands = b.stop !== null && b.stop - b.s < 1.5 && b.v < 0.5;
      if (stands || (close && b.still > 2)) {
        r.there = true;
        b.stop = b.s;
      } else if (flow.now - r.since > LOST || flow.blazes.length === 0) this.end(r);
      return;
    }
    let [next, least] = [null as Blaze | null, REACH];
    for (const f of flow.blazes) {
      const far = Math.hypot(f.x - b.x, f.y - b.y);
      if (far < least) [next, least] = [f, far];
    }
    if (!next) return this.end(r);
    next.water -= TICK;
    this.jets.push({ x: b.x + b.dx, y: b.y + b.dy, tx: next.x, ty: next.y });
  }

  private end(r: Run) {
    r.b.stop = null;
    this.runs = this.runs.filter((o) => o !== r);
  }
}
