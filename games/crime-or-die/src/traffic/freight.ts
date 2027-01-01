/**
 * Lorries in and out of the harbour. One that comes by a gate anyway turns in: the bar goes up, it makes a
 * round behind the gate, stands there while it is loaded, and joins the traffic again. All the while it is
 * an ordinary one of the traffic, so it can be hit and stolen like the others.
 */
import { together } from "./areas";
import type { Machine } from "./atwork";
import type { Body } from "./body";
import type { Flow } from "./flow";
import type { Lane } from "./lanes";
import { type Line, rounded } from "./line";

const TICK = 0.1;
/** Metres from the middle of a gate to each of its two lanes. */
const LANE = 3.3;
/** Metres per second in a yard, and how hard it brakes for that. */
const [SLOW, BRAKE] = [4.6, 1.6];
/** Seconds from one lorry to the next at one gate, at least. */
const AGAIN = 14;
const NAMES = ["flatbed", "cratewell", "packhorse", "earthmaw"];

interface Yard {
  gate: Machine;
  lane: Lane;
  /** Where it leaves the lane, and where it comes back on it. */
  out: number;
  back: number;
  way: Line;
  /** Metres along that way: where it is loaded, and where it waits for a gap. */
  dock: number;
  wait: number;
  next: number;
}
interface Visit {
  b: Body;
  yard: Yard;
  /** Where its way through the yard begins, along its own way. */
  start: number;
  top: number;
  /** Seconds it still stands at the dock. Null: not there yet. */
  left: number | null;
  gone: boolean;
}

export class Freight {
  visits: Visit[] = [];
  private readonly yards = new Map<string, Yard | null>();
  private ticks = 0;
  constructor(private readonly flow: Flow) {}

  clear() {
    this.visits = [];
    this.flow.works.bars.clear();
    for (const y of this.yards.values()) if (y) y.next = 0;
  }

  step() {
    this.visits = this.visits.filter((v) => this.go(v));
    this.bars();
    if (++this.ticks % 5 !== 0) return;
    const { area, now, works, bodies } = this.flow;
    for (const m of together(area, (a) => works.near(a.x0, a.y0, a.x1, a.y1).machines)) {
      if (m.what !== "gate") continue;
      const yard = this.yardOf(m);
      if (!yard || now < yard.next || this.visits.some((v) => v.yard === yard)) continue;
      const send = (b: Body): boolean => {
        const start = this.flow.detour(b, yard.lane, yard.out, yard.way, yard.back);
        if (start === null) return false;
        this.visits.push({ b, yard, start, top: b.top, left: null, gone: false });
        return true;
      };
      const comes = bodies.some((b) => {
        const long = b.vehicle?.family === "truck" || b.vehicle?.family === "lorry";
        return long && b.stop === null && b.halt === null && send(b);
      });
      if (comes || now < yard.next + 6) continue;
      // Nobody comes by. Then one is sent, from where nobody looks.
      for (let s = yard.out - 45; s > 8; s -= 12) {
        if (!this.flow.unseen(yard.lane, s, 9)) continue;
        const name = NAMES[Math.floor(now) % NAMES.length] as string;
        const b = this.flow.dispatch(name, { lane: yard.lane, s, turns: [], stop: 0 });
        [b.stop, b.top] = [null, 12];
        send(b);
        break;
      }
    }
  }

  /** One lorry on its round. False when that is over. */
  private go(v: Visit): boolean {
    const { b, yard, start } = v;
    const { flow } = this;
    // Stolen, hit, or too far off.
    if (!flow.bodies.includes(b)) {
      yard.next = flow.now + AGAIN;
      return false;
    }
    const at = b.s - start;
    if (at > yard.way.long + b.long) {
      b.top = v.top;
      b.halt = null;
      yard.next = flow.now + AGAIN;
      return false;
    }
    // Slowly through the gate and round the yard.
    const before = Math.max(0, -at - b.long / 2);
    b.top = Math.min(v.top, Math.sqrt(SLOW * SLOW + 2 * BRAKE * before));
    const nose = b.long / 2;
    if (v.left === null) {
      b.halt = start + yard.dock;
      if (b.halt - b.s < 0.6 && b.v < 0.3) v.left = 7 + b.dice * 7;
    } else if (v.left > 0) {
      v.left -= TICK;
    } else if (!v.gone) {
      // At the road it lets everybody pass first.
      b.halt = start + yard.wait - nose;
      const close = b.halt - b.s < 1;
      if (close && flow.isFree(b, yard.lane.line, yard.back - 34, yard.back + 8)) v.gone = true;
    } else b.halt = null;
    return true;
  }

  /** The bars go up for who stands before them, and down behind them. */
  private bars() {
    const { bars } = this.flow.works;
    const wanted = new Map<string, number>();
    for (const { b, yard } of this.visits) {
      const { gate } = yard;
      const [ex, ey] = [b.x - gate.x, b.y - gate.y];
      const a = ex * gate.dx + ey * gate.dy;
      const side = ey * gate.dx - ex * gate.dy < 0 ? 0 : 1;
      if (Math.abs(a) < b.long / 2 + 9) wanted.set(`${gate.key}:${side}`, 1);
    }
    for (const key of new Set([...bars.keys(), ...wanted.keys()])) {
      const up = bars.get(key) ?? 0;
      const goal = wanted.get(key) ?? 0;
      const next = up + Math.max(-TICK / 1.2, Math.min(TICK / 1.2, goal - up));
      if (next <= 0) bars.delete(key);
      else bars.set(key, next);
    }
  }

  private yardOf(m: Machine): Yard | null {
    let own = this.yards.get(m.key);
    if (own === undefined) {
      const lane = this.laneAt(m);
      // Its road is not close enough yet: ask again later.
      if (!lane) return null;
      own = this.find(m, lane);
      this.yards.set(m.key, own);
    }
    return own;
  }

  /** The lane at the kerb on this side, with the gate on its right. */
  private laneAt(m: Machine): Lane | null {
    let [lane, least] = [null as Lane | null, 60];
    for (const l of this.flow.lanesNear()) {
      const { s, off } = l.line.nearest(m.x, m.y);
      if (off >= least || s < 40 || s > l.line.long - 30) continue;
      const [tx, ty] = l.line.way(s);
      if (-ty * -m.dx + tx * -m.dy > 0.9) [lane, least] = [l, off];
    }
    return lane;
  }

  /** The way from the road through a gate, round behind it, and back. Null when something is in the way. */
  private find(m: Machine, lane: Lane): Yard | null {
    const { flow } = this;
    const at = (b: number, deep: number): [number, number] => [
      m.x - m.dx * deep - m.dy * b,
      m.y - m.dy * deep + m.dx * b,
    ];
    const { line } = lane;
    const least = line.nearest(m.x, m.y).off;
    const meet = (b: number) => line.nearest(...at(b, -least)).s;
    const [into, from] = [meet(-LANE), meet(LANE)];
    const [out, back] = [into - 11, from + 11];
    if (out < 25 || back > line.long - 16) return null;
    const spot = (s: number): [number, number] => {
      const o = line.locate(s, { x: 0, y: 0 });
      return [o.x, o.y];
    };
    const clear = (x: number, y: number) => flow.works.isClear(x, y, 1.5, m);
    // Round in the middle, or all of it on the left or the right when something stands there.
    const shapes = [0, -9, 9].flatMap((shift) =>
      Array.from({ length: 18 }, (_, k) => [8 + k * 3, shift] as const),
    );
    for (const [deep, shift] of shapes.sort((p, q) => p[0] - q[0])) {
      const turn = [
        at(-LANE, deep),
        at(-8 + shift, deep + 6),
        at(-8 + shift, deep + 16),
        at(8 + shift, deep + 16),
        at(8 + shift, deep + 6),
        at(LANE, deep),
      ];
      const points = [spot(out), spot(into), ...turn, spot(from), spot(back)];
      const way = rounded(
        points.map((p) => p[0]),
        points.map((p) => p[1]),
        10,
      );
      const inside = Array.from({ length: Math.floor(way.long / 2) }, (_, k) =>
        way.locate(k * 2, { x: 0, y: 0 }),
      ).filter((p) => (p.x - m.x) * m.dx + (p.y - m.y) * m.dy < 4);
      if (!inside.every((p) => clear(p.x, p.y))) continue;
      const dock = way.nearest(...at(shift, deep + 16)).s;
      const wait = way.nearest(...at(LANE, -(least - 4))).s;
      return { gate: m, lane, out, back, way, dock, wait, next: 0 };
    }
    return null;
  }
}
