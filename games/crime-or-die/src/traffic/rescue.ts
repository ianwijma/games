/**
 * The ambulance. Whoever is hurt too badly to get up waits a moment, and then one drives there over the
 * road, from out of sight and through red lights. Two medics get out and walk up to who is hurt. They kneel
 * beside them for a while, and then both get up. When nobody close by needs help any more they get in again
 * and drive off. Nobody who is hurt gets up without them.
 */
import { hash } from "../map/num";
import { CREW, lookOf } from "../people/folk";
import type { Body } from "./body";
import type { Flow } from "./flow";
import type { Lane, Turn } from "./lanes";
import type { Walker } from "./walker";

const TICK = 0.1;
/** Seconds somebody lies there before a call is made: at least, and how many more at most (feedback 222). */
const [WAIT, MORE] = [20, 12];
/** Metres from an ambulance where its medics help. */
const REACH = 50;
/** So many are on their way at once. */
const MOST = 2;
/** Seconds to help one person, and how long a medic stays with them while they get up. */
const [HELP, RISE] = [5, 1.2];
/** Metres per second of a medic: over a longer way, and for the last metres to somebody. */
const [JOG, PACE, CLOSE] = [3.6, 2, 7];
/** After so many seconds an ambulance that cannot get there gives up. */
const LOST = 60;
/** Seconds until the next try for somebody no ambulance could get to. */
const RETRY = 15;

interface Medic {
  w: Walker;
  task: Walker | null;
  /** Seconds of help still to give. Below zero the patient gets up. */
  left: number;
}
interface Run {
  b: Pick<Body, "x" | "y" | "dx" | "dy" | "long">;
  /** The ambulance while it is part of the traffic. Null: somebody took it, or ran into it. */
  body: Body | null;
  /** Where somebody needs help. */
  x: number;
  y: number;
  since: number;
  medics: Medic[] | null;
}

/** A way over the road: from a spot in a lane, over these turns, to a spot in the last lane. */
export interface Route {
  lane: Lane;
  s: number;
  turns: Turn[];
  stop: number;
}

export class Rescue {
  runs: Run[] = [];
  private sent = 0;
  private again = 0;
  /** Whom nobody could get to, and when to try again. */
  private later = new WeakMap<Walker, number>();

  constructor(private readonly flow: Flow) {}

  clear() {
    this.runs = [];
    this.again = 0;
  }

  step() {
    const { flow } = this;
    const { now, people } = flow;
    // An ambulance does not find who lies in a shop.
    const hurt = people.walkers.filter(
      (w) => w.hurt && w.state === "lie" && !w.indoors && !this.avoids(w),
    );
    for (const r of [...this.runs]) this.go(r, hurt);
    // One whose medics are all hurt themselves helps nobody.
    const busy = this.runs.filter((r) => !r.medics || r.medics.some((m) => !m.w.hurt));
    if (busy.length >= MOST || now < this.again) return;
    const next = hurt.find(
      (w) =>
        now - w.since > WAIT + w.look.dice * MORE &&
        now >= (this.later.get(w) ?? 0) &&
        !busy.some((r) => Math.hypot(r.x - w.x, r.y - w.y) < REACH),
    );
    if (!next) return;
    this.again = now + 2;
    const route = this.routeTo(next.x, next.y);
    // Somebody else first, or one person nobody can get to keeps everybody waiting.
    this.later.set(next, now + RETRY);
    if (!route) return;
    const b = flow.dispatch("ambulance", route);
    this.runs.push({ b, body: b, x: next.x, y: next.y, since: now, medics: null });
  }

  /** Whether the medics of this ambulance got out. */
  isOut(b: Body): boolean {
    return this.runs.some((r) => r.body === b && r.medics !== null);
  }

  /** Whom no ambulance comes for now, because it is a war zone there. For who knows about that: see `inWar` in `features/army/rules.ts`. */
  avoids: (w: Walker) => boolean = () => false;
  /** Medics of the army who kneel beside somebody: those have no ambulance. */
  readonly kneeling = new WeakSet<Walker>();

  /** Whether a medic kneels beside somebody now. */
  kneels(w: Walker): boolean {
    if (this.kneeling.has(w)) return true;
    return this.runs.some((r) =>
      r.medics?.some((m) => m.w === w && w.v === 0 && m.task !== null && m.left > 0),
    );
  }

  /** A medic who had to leave their ambulance does not walk off while somebody close by is hurt. */
  enlist(w: Walker, van: { x: number; y: number; dir: number; long: number }): boolean {
    const { walkers } = this.flow.people;
    const close = (o: Walker) => Math.hypot(o.x - van.x, o.y - van.y) < REACH;
    if (!walkers.some((o) => o.hurt && close(o))) return false;
    const m: Medic = { w, task: null, left: HELP };
    const { x, y, long } = van;
    const b = { x, y, long, dx: Math.cos(van.dir), dy: Math.sin(van.dir) };
    const old = this.runs.find((r) => !r.body && r.medics && Math.hypot(r.b.x - x, r.b.y - y) < 12);
    if (old) old.medics?.push(m);
    else this.runs.push({ b, body: null, x, y, since: this.flow.now, medics: [m] });
    return true;
  }

  /** The shortest way there that begins where nobody looks. */
  routeTo(x: number, y: number): Route | null {
    const { flow } = this;
    const lanes = flow.lanesNear();
    let [goal, least] = [null as Lane["stretch"] | null, 80];
    for (const { stretch } of lanes) {
      const { off } = stretch.line.nearest(x, y);
      if (off < least) [goal, least] = [stretch, off];
    }
    if (!goal) return null;
    const into = new Map<Lane, { lane: Lane; turn: Turn }[]>();
    for (const lane of lanes) {
      for (const turn of flow.roads.turns(lane)) {
        const list = into.get(turn.next);
        if (list) list.push({ lane, turn });
        else into.set(turn.next, [{ lane, turn }]);
      }
    }
    // From the goal back, always the closest lane first. `far` counts from the start of a lane.
    const known = new Map<Lane, { far: number; turn: Turn | null; stop: number }>();
    const open: { lane: Lane; far: number }[] = [];
    for (const lane of lanes) {
      if (lane.stretch !== goal) continue;
      const stop = Math.min(lane.line.long - 6, Math.max(8, lane.line.nearest(x, y).s - 5));
      known.set(lane, { far: stop, turn: null, stop });
      open.push({ lane, far: stop });
    }
    let best: { lane: Lane; s: number; far: number } | null = null;
    const done = new Set<Lane>();
    while (open.length > 0) {
      let i = 0;
      for (let k = 1; k < open.length; k++) {
        if ((open[k]?.far ?? 0) < (open[i]?.far ?? 0)) i = k;
      }
      const [{ lane, far }] = open.splice(i, 1) as [{ lane: Lane; far: number }];
      if (done.has(lane)) continue;
      done.add(lane);
      const own = known.get(lane);
      const last = own?.turn ? lane.line.long - 10 : (own?.stop ?? 0) - 25;
      for (let s = 8; s < last; s += 12) {
        if ((best && far - s >= best.far) || far - s < 30 || !flow.unseen(lane, s, 7)) continue;
        best = { lane, s, far: far - s };
      }
      for (const { lane: from, turn } of into.get(lane) ?? []) {
        const more = far + turn.line.long + from.line.long;
        if (done.has(from) || more >= (known.get(from)?.far ?? 700)) continue;
        known.set(from, { far: more, turn, stop: 0 });
        open.push({ lane: from, far: more });
      }
    }
    if (!best) return null;
    const turns: Turn[] = [];
    let at = known.get(best.lane);
    while (at?.turn) {
      turns.push(at.turn);
      at = known.get(at.turn.next);
    }
    return { lane: best.lane, s: best.s, turns, stop: at?.stop ?? 0 };
  }

  private go(r: Run, hurt: Walker[]) {
    const { flow } = this;
    // Somebody drove off with it, or it burned out. Who is out already goes on helping.
    if (r.body && !flow.bodies.includes(r.body)) r.body = null;
    const b = r.body;
    if (r.medics) {
      r.medics = r.medics.filter((m) => flow.people.walkers.includes(m.w));
      for (const m of [...r.medics]) {
        // Back on their feet, or done running from something: on with the work. Not while they still find out
        // what hit them.
        const free = !m.w.dazed && !m.w.foe;
        if (free && ["back", "walk", "stand"].includes(m.w.state)) m.w.state = "work";
        if (m.w.state === "work") this.help(r, m, hurt);
      }
      if (r.medics.length === 0) this.end(r);
      return;
    }
    if (!b) return this.end(r);
    const close = Math.hypot(b.x - r.x, b.y - r.y) < REACH - 5;
    const there = b.stop !== null && b.stop - b.s < 1.5 && b.v < 0.5;
    if (there || (close && b.still > 3)) {
      b.stop = b.s;
      r.medics = [];
      for (const side of [-1, 1]) {
        const back = b.long / 2 + 0.7;
        const look = lookOf(CREW.medic, hash(++this.sent, side + 2, 5, 77));
        const [x, y] = [
          b.x - b.dx * back - b.dy * side * 0.6,
          b.y - b.dy * back + b.dx * side * 0.6,
        ];
        const w = flow.people.join(x, y, look);
        if (!w) continue;
        w.state = "work";
        r.medics.push({ w, task: null, left: HELP });
      }
    } else if (flow.now - r.since > LOST || hurt.length === 0) this.end(r);
  }

  /** It drives on like everybody else. */
  private end(r: Run) {
    if (r.body) r.body.stop = null;
    this.runs = this.runs.filter((o) => o !== r);
  }

  private help(r: Run, m: Medic, hurt: Walker[]) {
    const { b, medics } = r;
    const { w } = m;
    // With somebody who gets up they stay until that one stands.
    const done = m.left <= 0 ? m.left < -RISE : m.task !== null && !hurt.includes(m.task);
    if (done) [m.task, m.left] = [null, HELP];
    if (!m.task) {
      // Somebody nobody helps yet, and otherwise together with the other one.
      const taken = (medics ?? []).map((o) => o.task);
      const near = hurt
        .filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < REACH)
        .sort((p, q) => Math.hypot(p.x - w.x, p.y - w.y) - Math.hypot(q.x - w.x, q.y - w.y));
      m.task = near.find((o) => !taken.includes(o)) ?? near[0] ?? null;
    }
    const { task } = m;
    if (m.left <= 0) {
      [w.v, m.left] = [0, m.left - TICK];
      return;
    }
    if (!task && !r.body) {
      // Nothing to get into any more: off on foot.
      w.state = "back";
      r.medics = (medics ?? []).filter((o) => o !== m);
      return;
    }
    const back = b.long / 2 + 0.5;
    const to = task ?? { x: b.x - b.dx * back, y: b.y - b.dy * back };
    const [ex, ey] = [to.x - w.x, to.y - w.y];
    const far = Math.hypot(ex, ey);
    if (far > 0.01) [w.dx, w.dy] = [ex / far, ey / far];
    if (far > (task ? 0.95 : 0.3)) {
      w.v = far > CLOSE ? JOG : PACE;
      const go = Math.min(far, w.v * TICK);
      w.steps += go;
      [w.x, w.y] = [w.x + w.dx * go, w.y + w.dy * go];
      return;
    }
    w.v = 0;
    if (!task) {
      this.flow.people.leave(w);
      r.medics = (medics ?? []).filter((o) => o !== m);
      return;
    }
    m.left -= TICK;
    if (m.left <= 0) this.flow.people.revive(task);
  }
}
