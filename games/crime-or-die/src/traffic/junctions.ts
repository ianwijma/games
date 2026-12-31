/**
 * Who may go over a junction. Everybody asks before the stop line: cars, trams, buses and people on a
 * zebra. You get it when nobody who is on it now, or was let on it before you, is in your way.
 */
import type { Arm, Junction } from "./lanes";
import type { Line } from "./line";
import { isSmall } from "./roads";

/** Anything that moves: where its middle is on its own way, and how long it is. */
export interface Mover {
  s: number;
  v: number;
  long: number;
  /** Who is right in front of it. */
  behind?: object | null;
}
/** The longest queue that is looked through, and after how many seconds before the line that is worth it. */
const [QUEUE, STUCK] = [12, 12];
/** Whether one stands still because, somewhere in front of it in the queue, the other one does. */
function waitsFor(one: Mover, other: Mover): boolean {
  if (one.v > 0.3) return false;
  let next: Mover["behind"] = one.behind;
  for (let k = 0; k < QUEUE && next; k++) {
    if (next === other) return true;
    next = (next as Partial<Mover>).behind;
  }
  return false;
}

/** One way over one junction, on the way of whoever drives it. */
export interface Crossing {
  junction: Junction;
  arm: Arm;
  /** The way itself, from stop line to stop line. */
  line: Line;
  /** Where that lies on the own way of who drives it. */
  from: number;
  to: number;
  /** Where it goes on: everybody with the same name needs room there. */
  out: string;
  granted: boolean;
  /** The most it can be taken with, in metres per second. */
  speed?: number;
  /** When it stood still before the line for the first time. */
  since: number;
}

export const GREEN = { main: 11, street: 7 };
/** Seconds of amber, and after it red for everybody. */
export const AMBER = 3;
export const CLEAR = 2;
/** Two that come this close to each other are in each other's way. */
const REACH = 2.35;
/** After so many seconds before the line nobody goes first any more. */
const PATIENCE = 6;

const met = new WeakMap<Line, WeakMap<Line, number>>();
/** How far along `a` it still is in the way of `b`, or -1 when they never meet. */
export function clash(a: Line, b: Line): number {
  let known = met.get(a);
  if (!known) {
    known = new WeakMap();
    met.set(a, known);
  }
  const old = known.get(b);
  if (old !== undefined) return old;
  let last = -1;
  const [p, q] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  for (let s = 0; s <= a.long; s += 0.9) {
    a.locate(s, p);
    for (let t = 0; t <= b.long; t += 0.9) {
      b.locate(t, q);
      const [dx, dy] = [p.x - q.x, p.y - q.y];
      if (dx * dx + dy * dy < REACH * REACH) {
        last = s;
        break;
      }
    }
  }
  known.set(b, last);
  return last;
}

/** A big junction takes longer to get over, so its lights take more time too. */
const greenOf = (j: Junction, group: number): number =>
  (j.arms.some((a) => a.group === group && !isSmall(a.stretch.road)) ? GREEN.main : GREEN.street) +
  Math.max(0, j.reach - 30) * 0.12;
const clearOf = (j: Junction): number => CLEAR + Math.max(0, j.reach - 30) / 10;

export type Light = "green" | "amber" | "red";
/** What the lights for a road show, and how many seconds until they change to or from green. */
export function lightOf(j: Junction, group: number, now: number): { light: Light; left: number } {
  let cycle = 0;
  let start = 0;
  for (let g = 0; g < j.groups; g++) {
    if (g === group) start = cycle;
    cycle += greenOf(j, g) + AMBER + clearOf(j);
  }
  const t = (((now + j.shift - start) % cycle) + cycle) % cycle;
  const green = greenOf(j, group);
  if (t < green) return { light: "green", left: green - t };
  return { light: t < green + AMBER ? "amber" : "red", left: cycle - t };
}

interface Holder {
  who: Mover;
  crossing: Crossing;
  /** When it asked for the last time, for who waits. */
  asked?: number;
}

export class Junctions {
  private readonly on = new Map<number, Holder[]>();
  /** Who has waited too long, per junction. */
  private readonly late = new Map<number, Holder[]>();

  clear() {
    this.on.clear();
    this.late.clear();
  }

  holders(j: Junction): readonly Holder[] {
    return this.on.get(j.id) ?? [];
  }

  /** Nobody is in the way of this one. `stuck`: it waits for so long that something must be wrong. */
  private free(who: Mover, c: Crossing, stuck: boolean): boolean {
    for (const h of this.on.get(c.junction.id) ?? []) {
      if (h.who === who) continue;
      if (follows(h.crossing, c)) continue;
      const until = clash(h.crossing.line, c.line);
      // Past the spot where they meet it is out of the way, even when it is still on the junction.
      if (until < 0 || h.who.s - h.who.long / 2 >= h.crossing.from + until) continue;
      // Who stands on it in the queue behind this one can only leave after it. Or both would wait forever.
      if (!stuck || !waitsFor(h.who, who)) return false;
    }
    return true;
  }

  ask(who: Mover, c: Crossing, now: number): boolean {
    if (!this.free(who, c, now - c.since > STUCK)) return this.wait(who, c, now);
    for (const h of this.late.get(c.junction.id) ?? []) {
      // Whoever has red now does not ask, and so does not count.
      if (now - (h.asked ?? 0) > 0.35) continue;
      if (h.who === who || h.crossing.since >= c.since || follows(h.crossing, c)) continue;
      if (clash(h.crossing.line, c.line) >= 0) return false;
    }
    this.take(who, c);
    return true;
  }

  private wait(who: Mover, c: Crossing, now: number): false {
    if (now - c.since > PATIENCE) {
      const list = this.late.get(c.junction.id) ?? [];
      const own = list.find((h) => h.who === who);
      if (own) [own.crossing, own.asked] = [c, now];
      else list.push({ who, crossing: c, asked: now });
      this.late.set(c.junction.id, list);
    }
    return false;
  }

  take(who: Mover, crossing: Crossing) {
    crossing.granted = true;
    this.forget(who, crossing);
    const list = this.on.get(crossing.junction.id);
    if (list) list.push({ who, crossing });
    else this.on.set(crossing.junction.id, [{ who, crossing }]);
  }

  /** It is over the junction, or does not want to go any more. */
  leave(who: Mover, c: Crossing) {
    c.granted = false;
    this.forget(who, c);
    const list = this.on.get(c.junction.id);
    const i = list?.findIndex((h) => h.who === who && h.crossing === c) ?? -1;
    if (i >= 0) list?.splice(i, 1);
  }

  private forget(who: Mover, c: Crossing) {
    const list = this.late.get(c.junction.id);
    const i = list?.findIndex((h) => h.who === who) ?? -1;
    if (i >= 0) list?.splice(i, 1);
  }
}

/** Both come out of the same lane: then the second simply drives behind the first. */
function follows(a: Crossing, b: Crossing): boolean {
  if (a.arm !== b.arm) return false;
  const [dx, dy] = [
    (a.line.x[0] as number) - (b.line.x[0] as number),
    (a.line.y[0] as number) - (b.line.y[0] as number),
  ];
  return dx * dx + dy * dy < 1.6 * 1.6;
}
