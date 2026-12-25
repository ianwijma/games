/**
 * A way over the lanes, for who has to be somewhere and does not mind the rules: a patrol car. The traffic has ways of its
 * own in `flow.ts`. What comes out is one line to follow. No screen and no dice of its own.
 */
import type { Flow } from "./flow";
import { Line } from "./line";
import type { Lane, Turn } from "./roads";

interface Spot {
  x: number;
  y: number;
}
/** Metres from a spot to a road that still counts as being on it, and to one that is close enough to begin at. */
const [ON, NEAR] = [9, 45];
/** Turning round in the street costs as much as so many metres. */
const ROUND = 30;
/** The most lanes that are looked at, so nobody waits for a way that is not there. */
const MOST = 260;
/** Metres before the end of a line where nothing goes on any more. */
const END = 4;

/** The lanes close to a spot, the best one first: close by, and going the way somebody looks. */
function lanesAt(flow: Flow, { x, y }: Spot, dir: number | null, far: number) {
  const out: { lane: Lane; s: number; cost: number }[] = [];
  for (const stretch of flow.roads.stretchesIn(x - far, y - far, x + far, y + far)) {
    // Onto a highway on legs only its ramps lead.
    if (stretch.deck) continue;
    for (const way of [1, -1] as const) {
      const [lane] = flow.roads.lanesOf(stretch, way);
      if (!lane) continue;
      const { s, off } = lane.line.nearest(x, y);
      if (off > far) continue;
      const [dx, dy] = lane.line.way(s);
      const back = dir !== null && dx * Math.cos(dir) + dy * Math.sin(dir) < -0.2;
      out.push({ lane, s, cost: off * 2 + (back ? ROUND : 0) });
    }
  }
  return out.sort((a, b) => a.cost - b.cost);
}

/** Adds the points of a line between two distances. */
function lay(line: Line, from: number, to: number, x: number[], y: number[]) {
  if (to <= from) return;
  const spot = { x: 0, y: 0 };
  const put = (s: number) => {
    line.locate(s, spot);
    const [px, py] = [x[x.length - 1], y[y.length - 1]];
    if (px !== undefined && Math.hypot(spot.x - px, spot.y - (py as number)) < 0.2) return;
    x.push(spot.x);
    y.push(spot.y);
  };
  put(from);
  for (const s of line.at) if (s > from && s < to) put(s);
  put(to);
}
/** One line out of the lanes and the turns between them. */
function join(first: Lane, from: number, turns: readonly Turn[], stop: number): Line | null {
  const [x, y]: [number[], number[]] = [[], []];
  let [lane, s] = [first, from];
  for (const turn of turns) {
    lay(lane.line, s, lane.line.long, x, y);
    lay(turn.line, 0, turn.line.long, x, y);
    [lane, s] = [turn.next, 0];
  }
  lay(lane.line, s, stop, x, y);
  return x.length > 1 ? new Line(x, y) : null;
}

/** The shortest way over the road from one spot to another. Null: there is none, or it is too far. */
export function wayTo(flow: Flow, from: Spot & { dir: number }, to: Spot): Line | null {
  const starts = lanesAt(flow, from, from.dir, NEAR).slice(0, 4);
  const goals = new Map(lanesAt(flow, to, null, NEAR).map((g) => [g.lane, g] as const));
  if (starts.length === 0 || goals.size === 0) return null;
  /** From the end of a lane it is at least so far. */
  const left = ({ line }: Lane) => {
    const end = line.x.length - 1;
    return Math.hypot((line.x[end] as number) - to.x, (line.y[end] as number) - to.y);
  };
  interface Step {
    lane: Lane;
    /** Metres until the end of this lane. */
    far: number;
    turn: Turn | null;
    before: Step | null;
    start: number;
  }
  const open: Step[] = [];
  const done = new Set<Lane>();
  let best: { step: Step; stop: number; far: number } | null = null;
  const reach = (step: Step, begins: number, far: number) => {
    const goal = goals.get(step.lane);
    if (!goal || goal.s < begins) return;
    const whole = far + goal.s - begins + goal.cost;
    if (!best || whole < best.far) best = { step, stop: goal.s, far: whole };
  };
  for (const { lane, s, cost } of starts) {
    const step: Step = { lane, far: cost + lane.line.long - s, turn: null, before: null, start: s };
    reach(step, s, cost);
    open.push(step);
  }
  for (let k = 0; k < MOST && open.length > 0; k++) {
    let i = 0;
    const cost = (s: Step) => s.far + left(s.lane);
    for (let n = 1; n < open.length; n++) {
      if (cost(open[n] as Step) < cost(open[i] as Step)) i = n;
    }
    const [step] = open.splice(i, 1) as [Step];
    if (best && (best as { far: number }).far <= cost(step)) break;
    if (done.has(step.lane)) continue;
    done.add(step.lane);
    for (const turn of flow.roads.turns(step.lane)) {
      if (done.has(turn.next)) continue;
      const far = step.far + turn.line.long;
      const next: Step = {
        lane: turn.next,
        far: far + turn.next.line.long,
        turn,
        before: step,
        start: 0,
      };
      reach(next, 0, far);
      open.push(next);
    }
  }
  if (!best) return null;
  const { step, stop } = best as { step: Step; stop: number };
  const turns: Turn[] = [];
  let at: Step = step;
  while (at.before) {
    turns.unshift(at.turn as Turn);
    at = at.before;
  }
  return join(at.lane, at.start, turns, stop);
}

/**
 * Drives around, `long` metres or more. `around`: rather inside of this circle. `roll` gives the dice, from 0 to 1.
 */
export function strollFrom(
  flow: Flow,
  from: Spot & { dir: number },
  long: number,
  around: (Spot & { r: number }) | null,
  roll: () => number,
): Line | null {
  const [start] = lanesAt(flow, from, from.dir, NEAR);
  if (!start) return null;
  const turns: Turn[] = [];
  let { lane } = start;
  let far = lane.line.long - start.s;
  while (far < long) {
    const all = flow.roads.turns(lane);
    if (all.length === 0) break;
    const weights = all.map(({ next }) => {
      if (!around) return 1;
      const end = next.line.x.length - 1;
      const [x, y] = [next.line.x[end] as number, next.line.y[end] as number];
      return Math.hypot(x - around.x, y - around.y) < around.r ? 1 : 0.02;
    });
    let left = roll() * weights.reduce((a, b) => a + b, 0);
    const turn = all.find((_, i) => {
      left -= weights[i] as number;
      return left <= 0;
    }) as Turn;
    turns.push(turn);
    lane = turn.next;
    far += turn.line.long + lane.line.long;
  }
  return join(start.lane, start.s, turns, lane.line.long - END);
}
export const onRoad = (flow: Flow, at: Spot): boolean => lanesAt(flow, at, null, ON).length > 0;

/** A spot on a road: its middle line there, which way they drive on this side of it, and half its width. */
export interface Across extends Spot {
  dx: number;
  dy: number;
  half: number;
}
/** Metres from a junction to where something can lie across the road. */
const CLEAR = 9;
/** Where somebody is after so many metres, when they go straight on at every junction. Null: the road ends before that. */
export function aheadOf(flow: Flow, from: Spot & { dir: number }, long: number): Across | null {
  const [start] = lanesAt(flow, from, from.dir, NEAR);
  if (!start) return null;
  let { lane, s } = start;
  let left = long;
  for (let k = 0; k < 14; k++) {
    const { line, stretch } = lane;
    if (stretch.deck || lane.fixed) return null;
    const at = Math.max(s + left, CLEAR);
    if (at <= line.long - CLEAR) {
      const [spot, mid] = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ];
      line.locate(at, spot);
      stretch.line.locate(stretch.line.nearest(spot.x, spot.y).s, mid);
      const [dx, dy] = line.way(at);
      return { ...mid, dx, dy, half: stretch.half };
    }
    left -= line.long - s;
    const [ux, uy] = line.way(line.long);
    let [best, most] = [null as Turn | null, Number.NEGATIVE_INFINITY];
    for (const turn of flow.roads.turns(lane)) {
      const [vx, vy] = turn.next.line.way(0);
      const on = ux * vx + uy * vy;
      if (on > most) [best, most] = [turn, on];
    }
    if (!best) return null;
    left = Math.max(0, left - best.line.long);
    [lane, s] = [best.next, 0];
  }
  return null;
}
